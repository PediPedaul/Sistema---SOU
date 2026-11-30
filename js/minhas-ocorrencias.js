(function () {
  'use strict';
  const porId = id => document.getElementById(id);
  const conteudo = porId('painel-conteudo');
  if (!conteudo) return;
  const auth = window.SGOCidadaoAuth;
  const lista = porId('painel-lista');
  const mensagem = porId('painel-mensagem');
  const campos = porId('painel-filtros-campos');
  const idsFiltros = ['painel-protocolo', 'painel-status', 'painel-tipo'];
  const idsIndicadores = ['total', 'aguardando', 'andamento', 'resolvidas'];
  let registros = [];
  let usuarioId = null;
  let versaoLeitura = 0;
  const cartoes = new Map();

  function avisar(texto, erro = false) {
    mensagem.textContent = texto;
    mensagem.hidden = !texto;
    mensagem.classList.toggle('is-error', erro);
    porId('painel-recuperacao').hidden = !erro;
  }
  function limparDados() {
    registros = [];
    cartoes.clear();
    lista.replaceChildren();
    idsIndicadores.forEach(id => {
      porId(`painel-${id}`).textContent = '—';
    });
    porId('painel-saudacao').textContent = '';
    porId('painel-contagem').textContent = '';
    porId('painel-vazio').hidden = true;
    porId('painel-sem-resultados').hidden = true;
    campos.disabled = true;
    conteudo.hidden = true;
  }
  function proteger() {
    try {
      const pessoa = auth.obterSessao();
      if (pessoa) return pessoa;
      ++versaoLeitura;
      limparDados();
      avisar('Entre na sua conta de cidadão para acessar o Meu Painel.');
      window.location.replace('login.html?retorno=painel');
    } catch (erro) {
      ++versaoLeitura;
      limparDados();
      avisar(erro.message, true);
    }
    return null;
  }
  function opcoes(id, valores) {
    valores.forEach(valor => {
      const opcao = document.createElement('option');
      opcao.value = valor;
      opcao.textContent = valor;
      porId(id).appendChild(opcao);
    });
  }
  opcoes('painel-status', window.SGO.STATUS);
  opcoes('painel-tipo', window.SGO.TIPOS);

  function elemento(tag, texto, classe) {
    const el = document.createElement(tag);
    if (texto !== undefined) el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }
  function criarCartao(item) {
    const cartao = elemento('article', undefined, 'personal-record');
    const cabecalho = elemento('div', undefined, 'personal-record-heading');
    const titulo = elemento('h3', item.protocolo);
    titulo.id = `pessoal-${item.protocolo}`;
    cartao.setAttribute('aria-labelledby', titulo.id);
    const status = elemento('span', item.status, 'status-badge');
    status.setAttribute('data-status', item.status);
    cabecalho.appendChild(titulo);
    cabecalho.appendChild(status);
    cartao.appendChild(cabecalho);
    const detalhes = elemento('dl', undefined, 'personal-record-data');
    [
      ['Tipo', item.tipo],
      ['Gravidade', item.gravidade],
      ['Criada em', item.dataCriacao, true],
      ...(item.dataAtualizacao ? [['Última atualização', item.dataAtualizacao, true]] : [])
    ].forEach(([rotulo, valor, data]) => {
      const grupo = elemento('div');
      grupo.appendChild(elemento('dt', rotulo));
      const dd = elemento('dd');
      if (data) {
        const time = elemento('time', new Date(valor).toLocaleString('pt-BR'));
        time.setAttribute('datetime', valor);
        dd.appendChild(time);
      } else dd.textContent = valor;
      grupo.appendChild(dd);
      detalhes.appendChild(grupo);
    });
    cartao.appendChild(detalhes);
    const link = elemento('a', 'Ver detalhes →', 'button button-secondary personal-detail-link');
    link.href = `consultar.html?protocolo=${encodeURIComponent(item.protocolo)}`;
    link.setAttribute('aria-label', `Ver detalhes da ocorrência ${item.protocolo}`);
    cartao.appendChild(link);
    return cartao;
  }
  function filtrar() {
    const pessoa = proteger();
    if (!pessoa) return;
    if (pessoa.id !== usuarioId) return carregar();
    const protocolo = porId('painel-protocolo').value.replace(/\s+/g, '').toUpperCase();
    const status = porId('painel-status').value;
    const tipo = porId('painel-tipo').value;
    const encontrados = registros.filter(
      item =>
        item.usuarioId === pessoa.id &&
        (!protocolo || item.protocolo.includes(protocolo)) &&
        (!status || item.status === status) &&
        (!tipo || item.tipo === tipo)
    );
    const visiveis = encontrados.map(item => {
      const assinatura = JSON.stringify([
        item.protocolo,
        item.tipo,
        item.gravidade,
        item.status,
        item.dataCriacao,
        item.dataAtualizacao
      ]);
      let salvo = cartoes.get(item.id);
      if (!salvo || salvo.assinatura !== assinatura) {
        salvo = { assinatura, elemento: criarCartao(item) };
        cartoes.set(item.id, salvo);
      }
      return salvo.elemento;
    });
    // Mantém os mesmos nós quando nada mudou, preservando foco e posição de rolagem.
    const desejados = new Set(visiveis);
    Array.from(lista.children).forEach(el => {
      if (!desejados.has(el)) lista.removeChild(el);
    });
    visiveis.forEach((el, indice) => {
      if (lista.children[indice] !== el) lista.insertBefore(el, lista.children[indice] || null);
    });
    const existentes = new Set(registros.map(item => item.id));
    for (const id of cartoes.keys()) if (!existentes.has(id)) cartoes.delete(id);
    porId('painel-contagem').textContent =
      `${encontrados.length} de ${registros.length} ocorrências`;
    porId('painel-vazio').hidden = registros.length !== 0;
    porId('painel-sem-resultados').hidden = registros.length === 0 || encontrados.length > 0;
  }
  async function carregar() {
    const versao = ++versaoLeitura;
    const pessoa = proteger();
    if (!pessoa) return;
    const manterVisivel = usuarioId === pessoa.id && !conteudo.hidden;
    if (usuarioId !== pessoa.id)
      idsFiltros.forEach(id => {
        porId(id).value = '';
      });
    usuarioId = pessoa.id;
    if (!manterVisivel) {
      limparDados();
      avisar('Carregando suas ocorrências…');
    }
    try {
      const dados = await window.SGO.repositorio.listarDoCidadao();
      if (versao !== versaoLeitura) return;
      const atual = proteger();
      if (!atual) return;
      if (atual.id !== pessoa.id) return carregar();
      registros = dados.sort(
        (a, b) =>
          Date.parse(b.dataCriacao) - Date.parse(a.dataCriacao) ||
          b.protocolo.localeCompare(a.protocolo)
      );
      const totais = {
        total: registros.length,
        aguardando: registros.filter(item => ['Recebida', 'Em análise'].includes(item.status))
          .length,
        andamento: registros.filter(item => item.status === 'Em andamento').length,
        resolvidas: registros.filter(item => item.status === 'Resolvida').length
      };
      idsIndicadores.forEach(id => {
        porId(`painel-${id}`).textContent = String(totais[id]);
      });
      porId('painel-saudacao').textContent =
        `Olá, ${atual.nome}. Acompanhe suas solicitações e contribua para uma cidade melhor.`;
      conteudo.hidden = false;
      campos.disabled = false;
      avisar('');
      filtrar();
    } catch (erro) {
      if (versao !== versaoLeitura) return;
      const atual = proteger();
      if (!atual) return;
      if (atual.id !== pessoa.id) return carregar();
      limparDados();
      avisar(erro.message, true);
    }
  }
  idsFiltros.forEach(id =>
    porId(id).addEventListener(id === 'painel-protocolo' ? 'input' : 'change', filtrar)
  );
  porId('painel-filtros').addEventListener('submit', evento => {
    evento.preventDefault();
    return filtrar();
  });
  porId('painel-limpar').addEventListener('click', () => {
    idsFiltros.forEach(id => {
      porId(id).value = '';
    });
    return filtrar();
  });
  window.addEventListener('sgo:cidadao-sessao', carregar);
  window.addEventListener('focus', carregar);
  window.addEventListener('storage', evento => {
    if ([window.SGO.CHAVE, window.SGOCidadaos.CHAVE, auth.CHAVE_SESSAO, null].includes(evento.key))
      return carregar();
  });
  window.addEventListener('pagehide', () => {
    ++versaoLeitura;
    limparDados();
  });
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) return carregar();
  });
  carregar();
})();
