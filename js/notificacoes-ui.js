(function () {
  'use strict';
  const host = document.getElementById('cidadao-notificacoes');
  if (!host) return;
  const api = window.SGOAcompanhamento;
  const criar = (tag, texto, classe) => {
    const el = document.createElement(tag);
    if (texto !== undefined) el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  };
  const sino = criar('button', '🔔', 'notification-bell');
  sino.type = 'button';
  sino.setAttribute('aria-label', 'Notificações');
  sino.setAttribute('aria-expanded', 'false');
  sino.setAttribute('aria-controls', 'central-notificacoes');
  const contador = criar('span', '0');
  contador.setAttribute('aria-hidden', 'true');
  sino.appendChild(contador);
  const painel = criar('section', undefined, 'notification-panel');
  painel.id = 'central-notificacoes';
  painel.setAttribute('aria-label', 'Central de notificações');
  painel.hidden = true;
  const titulo = criar('h2', 'Suas notificações');
  const fechar = criar('button', 'Fechar', 'button button-secondary');
  fechar.type = 'button';
  const mensagem = criar('p', '', 'field-help');
  mensagem.setAttribute('role', 'status');
  const todas = criar('button', 'Marcar todas como lidas', 'button button-secondary');
  todas.type = 'button';
  const lista = criar('div');
  painel.appendChild(titulo);
  painel.appendChild(fechar);
  painel.appendChild(mensagem);
  painel.appendChild(todas);
  painel.appendChild(lista);
  host.appendChild(sino);
  host.appendChild(painel);
  let usuario = null,
    versao = 0,
    assinatura = '',
    dados = [],
    ocupado = false;
  function fecharPainel(foco = false) {
    painel.hidden = true;
    sino.setAttribute('aria-expanded', 'false');
    if (foco && !host.hidden) sino.focus();
  }
  function limpar() {
    ++versao;
    usuario = null;
    assinatura = '';
    dados = [];
    lista.replaceChildren();
    contador.textContent = '0';
    host.hidden = true;
    fecharPainel();
  }
  async function marcar(ids) {
    if (ocupado) return;
    const conta = usuario;
    ocupado = true;
    todas.disabled = true;
    try {
      await api.marcar(ids);
      await atualizar();
    } catch (erro) {
      if (conta === usuario) mensagem.textContent = erro.message;
    } finally {
      ocupado = false;
      todas.disabled = !dados.some(item => !item.lida);
    }
  }
  function renderizar(itens) {
    const nova = JSON.stringify(itens);
    if (assinatura === nova) return;
    assinatura = nova;
    // Reutiliza as linhas e seus controles para não deslocar rolagem/foco ao marcar leitura.
    const existentes = new Map(Array.from(lista.children, el => [el.dataset.evento, el]));
    const presentes = new Set(itens.map(item => item.id));
    for (const [id, el] of existentes) if (!presentes.has(id)) lista.removeChild(el);
    itens.forEach((item, indice) => {
      let linha = existentes.get(item.id);
      if (!linha) {
        linha = criar('article', undefined, 'notification-item');
        linha.dataset.evento = item.id;
        linha.appendChild(criar('h3', 'Atualização na sua ocorrência'));
        linha.appendChild(
          criar('p', 'O protocolo ' + item.protocolo + ' recebeu uma atualização.')
        );
        linha.appendChild(criar('p', api.resumo(item.alteracoes)));
        const data = criar('time', new Date(item.data).toLocaleString('pt-BR'));
        data.setAttribute('datetime', item.data);
        linha.appendChild(data);
        linha.appendChild(criar('p'));
        const ler = criar('button', 'Marcar como lida', 'button button-secondary');
        ler.type = 'button';
        ler.addEventListener('click', () => marcar([item.id]));
        linha.appendChild(ler);
        const link = criar('a', 'Abrir ocorrência', 'button button-secondary');
        link.href =
          (document.body.dataset.root || '.') +
          '/consultar.html?protocolo=' +
          encodeURIComponent(item.protocolo);
        linha.appendChild(link);
      }
      linha.classList.toggle('is-unread', !item.lida);
      linha.children[4].textContent = item.lida ? 'Lida' : 'Não lida';
      linha.children[5].disabled = item.lida;
      if (lista.children[indice] !== linha)
        lista.insertBefore(linha, lista.children[indice] || null);
    });
  }
  async function atualizar() {
    ++versao;
    let leitura = versao;
    let pessoa;
    try {
      pessoa = window.SGOCidadaoAuth.obterSessao();
      if (!pessoa) {
        limpar();
        return;
      }
      if (usuario !== pessoa.id) {
        limpar();
        usuario = pessoa.id;
      }
      leitura = versao;
      host.hidden = false;
      const itens = await api.listar();
      if (leitura !== versao || window.SGOCidadaoAuth.obterSessao()?.id !== pessoa.id) return;
      dados = itens;
      const naoLidas = itens.filter(item => !item.lida).length;
      contador.textContent = String(naoLidas);
      sino.setAttribute('aria-label', 'Notificações: ' + naoLidas + ' não lidas');
      mensagem.textContent = itens.length
        ? naoLidas + ' notificações não lidas.'
        : 'Você ainda não tem notificações.';
      todas.disabled = ocupado || !naoLidas;
      renderizar(itens);
    } catch (erro) {
      if (leitura !== versao) return;
      lista.replaceChildren();
      dados = [];
      assinatura = '';
      contador.textContent = '—';
      sino.setAttribute('aria-label', 'Notificações indisponíveis');
      todas.disabled = true;
      mensagem.textContent = erro.message;
    }
  }
  sino.addEventListener('click', () => {
    painel.hidden = !painel.hidden;
    sino.setAttribute('aria-expanded', String(!painel.hidden));
    if (!painel.hidden) {
      fechar.focus();
      atualizar();
    }
  });
  fechar.addEventListener('click', () => fecharPainel(true));
  painel.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      fecharPainel(true);
    }
  });
  todas.addEventListener('click', () =>
    marcar(dados.filter(item => !item.lida).map(item => item.id))
  );
  window.addEventListener('focus', atualizar);
  window.addEventListener('pageshow', atualizar);
  window.addEventListener('pagehide', limpar);
  window.addEventListener('sgo:cidadao-sessao', atualizar);
  window.addEventListener('sgo:notificacoes', atualizar);
  window.addEventListener('storage', e => {
    if (
      e.key === null ||
      e.key === window.SGO.CHAVE ||
      e.key === window.SGOCidadaos.CHAVE ||
      e.key === window.SGOCidadaoAuth.CHAVE_SESSAO ||
      e.key?.startsWith(api.CHAVE)
    )
      atualizar();
  });
  atualizar();
})();
