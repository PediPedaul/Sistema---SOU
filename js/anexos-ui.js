(function () {
  'use strict';
  function elemento(tag, texto, classe) {
    const el = document.createElement(tag);
    if (texto !== undefined) el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }

  function criarSeletor() {
    const campo = document.getElementById('fotografias');
    if (!campo) return null;
    const adicionar = document.getElementById('adicionar-fotografias');
    const lista = document.getElementById('fotos-previa');
    const contador = document.getElementById('fotos-contagem');
    const aviso = document.getElementById('fotos-mensagem');
    let itens = [];
    let processando = false;
    let bloqueado = false;
    let versao = 0;

    function informar(texto, erro = false) {
      aviso.textContent = texto;
      aviso.hidden = !texto;
      aviso.classList.toggle('is-error', erro);
    }
    function liberarUrls() {
      itens.forEach(item => {
        if (item.url) URL.revokeObjectURL(item.url);
        item.url = null;
      });
      lista.replaceChildren();
    }
    function renderizar() {
      lista.replaceChildren();
      itens.forEach((item, indice) => {
        if (!item.url) item.url = URL.createObjectURL(item.arquivo);
        const cartao = elemento('figure', undefined, 'photo-card');
        const img = elemento('img');
        img.src = item.url;
        img.alt = `Prévia da fotografia ${indice + 1}: ${item.arquivo.name}`;
        const nome = elemento('figcaption', item.arquivo.name);
        const remover = elemento('button', 'Remover', 'button button-secondary');
        remover.type = 'button';
        remover.disabled = bloqueado || processando;
        remover.setAttribute(
          'aria-label',
          `Remover fotografia ${indice + 1}: ${item.arquivo.name}`
        );
        remover.addEventListener('click', () => {
          if (bloqueado || processando) return;
          URL.revokeObjectURL(item.url);
          itens = itens.filter(atual => atual !== item);
          informar('Fotografia removida.');
          renderizar();
          adicionar.focus();
        });
        cartao.appendChild(img);
        cartao.appendChild(nome);
        cartao.appendChild(remover);
        lista.appendChild(cartao);
      });
      contador.textContent = `${itens.length} / 3 fotografias selecionadas`;
      adicionar.disabled = bloqueado || processando || itens.length >= 3;
      campo.disabled = bloqueado || processando || itens.length >= 3;
    }
    adicionar.addEventListener('click', () => campo.click());
    campo.addEventListener('change', async () => {
      if (processando || bloqueado) return;
      const selecionados = Array.from(campo.files || []);
      campo.value = '';
      if (!selecionados.length) return;
      const atual = ++versao;
      processando = true;
      informar('Verificando fotografias…');
      renderizar();
      const erros = [];
      for (const arquivo of selecionados) {
        try {
          if (atual !== versao) return;
          const arquivos = [...itens.map(item => item.arquivo), arquivo];
          window.SGOAnexos.validarLimites(arquivos);
          if (
            itens.some(
              item =>
                window.SGOAnexos.chaveArquivo(item.arquivo) ===
                window.SGOAnexos.chaveArquivo(arquivo)
            )
          )
            throw new Error('Esta fotografia já foi selecionada.');
          await window.SGOAnexos.validarArquivo(arquivo);
          if (atual !== versao) return;
          itens.push({ arquivo, url: null });
        } catch (erro) {
          erros.push(`${arquivo.name}: ${erro.message}`);
        }
      }
      if (atual === versao) {
        processando = false;
        renderizar();
        informar(
          erros.length ? erros.join(' ') : 'Fotografias prontas para o envio.',
          erros.length > 0
        );
      }
    });
    window.addEventListener('pagehide', () => {
      ++versao;
      processando = false;
      liberarUrls();
    });
    window.addEventListener('pageshow', evento => {
      if (evento.persisted) renderizar();
    });
    renderizar();
    return Object.freeze({
      arquivos: () => itens.map(item => item.arquivo),
      ocupado: () => processando,
      bloquear(valor) {
        bloqueado = valor;
        renderizar();
      },
      limpar() {
        ++versao;
        processando = false;
        liberarUrls();
        itens = [];
        campo.value = '';
        informar('');
        renderizar();
      }
    });
  }

  function criarGaleria(secao) {
    if (!secao) return null;
    const mensagem = elemento('p', '', 'visual-message');
    mensagem.setAttribute('role', 'status');
    const repetir = elemento(
      'button',
      'Tentar carregar fotografias novamente',
      'button button-secondary'
    );
    repetir.type = 'button';
    repetir.hidden = true;
    const lista = elemento('div', undefined, 'photo-grid');
    const modal = elemento('dialog', undefined, 'photo-dialog');
    const titulo = elemento('h3', 'Fotografia da ocorrência');
    titulo.id = `${secao.id}-ampliacao`;
    modal.setAttribute('aria-labelledby', titulo.id);
    const fechar = elemento('button', 'Fechar fotografia', 'button button-secondary');
    fechar.type = 'button';
    const imagem = elemento('img');
    const legenda = elemento('p');
    modal.appendChild(titulo);
    modal.appendChild(fechar);
    modal.appendChild(imagem);
    modal.appendChild(legenda);
    secao.appendChild(mensagem);
    secao.appendChild(repetir);
    secao.appendChild(lista);
    secao.appendChild(modal);
    let urls = [];
    let versao = 0;
    let chave = '';
    let registro = null;
    let origem = null;
    function fecharModal() {
      if (modal.open) modal.close();
      imagem.removeAttribute('src');
      if (origem?.isConnected) origem.focus();
      origem = null;
    }
    fechar.addEventListener('click', fecharModal);
    modal.addEventListener('cancel', evento => {
      evento.preventDefault();
      fecharModal();
    });
    modal.addEventListener('close', () => {
      imagem.removeAttribute('src');
    });
    function limpar() {
      ++versao;
      chave = '';
      registro = null;
      fecharModal();
      urls.forEach(url => URL.revokeObjectURL(url));
      urls = [];
      lista.replaceChildren();
      repetir.hidden = true;
      secao.hidden = true;
    }
    async function carregar(item, forcar = false) {
      const novaChave = JSON.stringify([item.id, item.anexosIds || []]);
      if (!forcar && chave === novaChave) return;
      limpar();
      registro = item;
      chave = novaChave;
      if (!item.anexosIds?.length) return;
      const atual = versao;
      secao.hidden = false;
      mensagem.hidden = false;
      mensagem.classList.remove('is-error');
      mensagem.textContent = 'Carregando fotografias…';
      try {
        const fotos = await window.SGOAnexos.listar(item);
        if (atual !== versao) return;
        fotos.forEach((foto, indice) => {
          const url = URL.createObjectURL(foto.blob);
          urls.push(url);
          const cartao = elemento('figure', undefined, 'photo-card');
          const ampliar = elemento('button', undefined, 'photo-open');
          ampliar.type = 'button';
          ampliar.setAttribute(
            'aria-label',
            `Ampliar fotografia ${indice + 1} da ocorrência ${item.protocolo}`
          );
          const img = elemento('img');
          img.src = url;
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = `Fotografia ${indice + 1} da ocorrência ${item.protocolo}`;
          img.addEventListener('error', () => {
            if (atual !== versao) return;
            mensagem.hidden = false;
            mensagem.classList.add('is-error');
            mensagem.textContent =
              'Não foi possível exibir uma fotografia. Tente carregá-la novamente.';
            repetir.hidden = false;
          });
          ampliar.appendChild(img);
          ampliar.appendChild(elemento('span', 'Ampliar fotografia'));
          ampliar.addEventListener('click', () => {
            origem = ampliar;
            imagem.src = url;
            imagem.alt = img.alt;
            legenda.textContent = `${item.protocolo} · ${foto.nomeArquivo}`;
            modal.showModal();
            fechar.focus();
          });
          cartao.appendChild(ampliar);
          cartao.appendChild(elemento('figcaption', foto.nomeArquivo));
          lista.appendChild(cartao);
        });
        mensagem.hidden = true;
      } catch (erro) {
        if (atual !== versao) return;
        urls.forEach(url => URL.revokeObjectURL(url));
        urls = [];
        lista.replaceChildren();
        mensagem.hidden = false;
        mensagem.textContent = erro.message;
        mensagem.classList.add('is-error');
        repetir.hidden = false;
      }
    }
    repetir.addEventListener('click', () => registro && carregar(registro, true));
    window.addEventListener('pagehide', limpar);
    return Object.freeze({ carregar, limpar });
  }
  window.SGOAnexosUI = Object.freeze({ criarSeletor, criarGaleria });
})();
