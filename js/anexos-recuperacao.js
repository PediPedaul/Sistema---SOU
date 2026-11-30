(function () {
  'use strict';
  const porId = id => document.getElementById(id);
  const secao = porId('recuperacao-fotos');
  if (!secao) return;
  const repo = window.SGO.repositorio;
  const lista = porId('recuperacao-lista');
  const mensagem = porId('recuperacao-mensagem');
  const verificar = porId('fotos-verificar');
  const dialogo = porId('recuperacao-confirmacao');
  const confirmar = porId('recuperacao-descartar');
  const urls = new Set();
  let versao = 0;
  let selecionada = null;
  let ocupada = false;

  function autenticado() {
    try {
      return window.sessionStorage.getItem('sgo:adminLogado') === 'true';
    } catch {
      return false;
    }
  }
  function avisar(texto, erro = false) {
    mensagem.textContent = texto;
    mensagem.hidden = false;
    mensagem.classList.toggle('is-error', erro);
  }
  function fechar() {
    selecionada = null;
    if (dialogo.open) dialogo.close();
    porId('recuperacao-arquivo').textContent = '';
  }
  function limpar() {
    versao++;
    fechar();
    lista.replaceChildren();
    mensagem.hidden = true;
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }
  function atual(v) {
    return v === versao && autenticado();
  }
  function botao(texto, acao) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'button button-secondary';
    item.textContent = texto;
    item.addEventListener('click', acao);
    return item;
  }
  async function copiar(foto) {
    if (ocupada || !autenticado()) return;
    ocupada = true;
    const v = versao;
    try {
      const recuperada = await repo.copiarFotografiaPendente(foto.id);
      if (!atual(v)) return;
      const url = URL.createObjectURL(recuperada.blob);
      urls.add(url);
      const link = document.createElement('a');
      const extensao = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[
        recuperada.tipoMime
      ];
      link.href = url;
      link.download = `recuperada-${foto.id}.${extensao}`;
      document.body.appendChild(link);
      try {
        link.click();
        avisar(
          'Cópia solicitada ao navegador. Confira a pasta de downloads. O arquivo original permanece preservado.'
        );
      } finally {
        link.remove();
        window.setTimeout(() => {
          URL.revokeObjectURL(url);
          urls.delete(url);
        }, 1000);
      }
    } catch (erro) {
      if (atual(v)) avisar(erro.message, true);
    } finally {
      ocupada = false;
    }
  }
  async function carregar() {
    if (ocupada || !autenticado()) return;
    ocupada = true;
    verificar.disabled = true;
    fechar();
    const v = ++versao;
    lista.replaceChildren();
    try {
      const fotos = await repo.listarFotografiasPendentes();
      if (!atual(v)) return;
      avisar(
        fotos.length
          ? `${fotos.length} fotografia(s) sem vínculo comprovado. Os arquivos foram preservados e não impedem novos envios independentes.`
          : 'Nenhuma fotografia sem referência foi encontrada. Diários inconsistentes, se existirem, permanecem preservados.'
      );
      for (const foto of fotos) {
        const item = document.createElement('li');
        const nome = document.createElement('strong');
        nome.textContent = foto.nomeArquivo;
        const detalhe = document.createElement('p');
        detalhe.className = 'field-help';
        detalhe.textContent = `Arquivo ${foto.id} · ${foto.tamanho} bytes · vínculo não comprovado`;
        const acoes = document.createElement('div');
        acoes.className = 'photo-actions';
        acoes.appendChild(botao('Recuperar cópia', () => copiar(foto)));
        acoes.appendChild(
          botao('Descartar…', () => {
            if (ocupada || !autenticado()) return;
            selecionada = foto;
            porId('recuperacao-arquivo').textContent = `${foto.nomeArquivo} · arquivo ${foto.id}`;
            dialogo.showModal();
          })
        );
        item.appendChild(nome);
        item.appendChild(detalhe);
        item.appendChild(acoes);
        lista.appendChild(item);
      }
      return true;
    } catch (erro) {
      if (atual(v)) avisar(`${erro.message} Nenhum arquivo foi descartado.`, true);
    } finally {
      ocupada = false;
      verificar.disabled = false;
    }
  }
  confirmar.addEventListener('click', async () => {
    if (ocupada || !selecionada || !autenticado()) return;
    const foto = selecionada;
    const v = versao;
    ocupada = true;
    confirmar.disabled = true;
    let descartada = false;
    try {
      await repo.descartarFotografiaPendente(foto.id, foto.id);
      descartada = true;
    } catch (erro) {
      if (atual(v)) avisar(erro.message, true);
    } finally {
      ocupada = false;
      confirmar.disabled = false;
      fechar();
    }
    if (descartada && atual(v)) {
      const atualizou = await carregar();
      if (autenticado())
        avisar(
          atualizou
            ? `Descarte confirmado somente para o arquivo ${foto.id}.`
            : `O descarte do arquivo ${foto.id} foi confirmado, mas a lista não pôde ser atualizada. Use Verificar pendências novamente.`,
          !atualizou
        );
    }
  });
  verificar.addEventListener('click', carregar);
  porId('recuperacao-cancelar').addEventListener('click', fechar);
  dialogo.addEventListener('cancel', fechar);
  dialogo.addEventListener('close', () => {
    selecionada = null;
  });
  porId('admin-sair').addEventListener('click', limpar);
  window.addEventListener('storage', limpar);
  window.addEventListener('pagehide', limpar);
})();
