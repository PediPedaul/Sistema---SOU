(function () {
  'use strict';
  const CHAVE = 'sgo:notificacoes-lidas:v1:';
  function sessao() {
    const pessoa = window.SGOCidadaoAuth.obterSessao();
    if (!pessoa) throw new Error('Entre na conta cidadã para consultar notificações.');
    const conta = window.SGOCidadaos.repositorio.buscarPorId(pessoa.id);
    if (!conta) throw new Error('Conta cidadã não encontrada.');
    return { id: pessoa.id, dataCriacao: conta.dataCriacao };
  }
  function leituras(id) {
    let texto;
    try {
      texto = window.localStorage.getItem(CHAVE + id);
    } catch {
      throw new Error('Não foi possível ler o estado das notificações.');
    }
    if (texto === null) return [];
    try {
      const base = JSON.parse(texto);
      if (
        base.versao !== 1 ||
        !Array.isArray(base.eventos) ||
        base.eventos.some(item => typeof item !== 'string') ||
        new Set(base.eventos).size !== base.eventos.length
      )
        throw new Error();
      return base.eventos;
    } catch {
      throw new Error(
        'O estado de leitura está inválido. Os dados foram preservados; nenhuma notificação foi marcada.'
      );
    }
  }
  async function listar() {
    const pessoa = sessao();
    const registros = await window.SGO.repositorio.listarDoCidadao();
    if (sessao().id !== pessoa.id) throw new Error('A conta ativa mudou.');
    const lidas = new Set(leituras(pessoa.id));
    return registros
      .flatMap(item =>
        (item.historico || [])
          .filter(evento => Date.parse(evento.data) >= Date.parse(pessoa.dataCriacao))
          .map(evento => ({
            id: evento.id,
            protocolo: item.protocolo,
            data: evento.data,
            alteracoes: { ...evento.alteracoes },
            lida: lidas.has(evento.id)
          }))
      )
      .sort((a, b) => Date.parse(b.data) - Date.parse(a.data) || b.id.localeCompare(a.id));
  }
  async function marcar(ids) {
    const pessoa = sessao();
    const gravar = async () => {
      if (sessao().id !== pessoa.id) throw new Error('A conta ativa mudou.');
      const notificacoes = await listar();
      if (sessao().id !== pessoa.id) throw new Error('A conta ativa mudou.');
      const permitidos = new Set(notificacoes.map(item => item.id));
      if (!Array.isArray(ids) || ids.some(id => !permitidos.has(id)))
        throw new Error('Notificação não encontrada para esta conta.');
      const eventos = [...new Set([...leituras(pessoa.id), ...ids])];
      try {
        window.localStorage.setItem(CHAVE + pessoa.id, JSON.stringify({ versao: 1, eventos }));
      } catch {
        throw new Error('Não foi possível marcar as notificações. Tente novamente.');
      }
    };
    if (window.navigator.locks) await window.navigator.locks.request(CHAVE + pessoa.id, gravar);
    else await gravar();
    if (typeof window.dispatchEvent === 'function')
      window.dispatchEvent(new Event('sgo:notificacoes'));
  }
  function resumo(alteracoes) {
    const partes = [];
    if (alteracoes.statusNovo)
      partes.push('Status: ' + alteracoes.statusAnterior + ' → ' + alteracoes.statusNovo);
    if (alteracoes.respostaAtualizada) partes.push('Resposta administrativa atualizada');
    return partes.join('. ');
  }
  function exibirHistorico(secao, item) {
    if (!secao) return;
    secao.replaceChildren();
    const titulo = document.createElement('h3');
    titulo.textContent = 'Histórico de acompanhamento';
    secao.appendChild(titulo);
    const eventos = item.historico || [];
    if (!eventos.length) {
      const vazio = document.createElement('p');
      vazio.textContent = 'Não há alterações registradas no histórico desta ocorrência.';
      secao.appendChild(vazio);
      return;
    }
    const lista = document.createElement('ol');
    lista.className = 'history-list';
    eventos.forEach(evento => {
      const linha = document.createElement('li');
      const texto = document.createElement('p');
      texto.textContent = resumo(evento.alteracoes);
      if (evento.alteracoes.statusNovo) {
        texto.className = 'status-badge';
        texto.setAttribute('data-status', evento.alteracoes.statusNovo);
      }
      const data = document.createElement('time');
      data.setAttribute('datetime', evento.data);
      data.textContent = new Date(evento.data).toLocaleString('pt-BR');
      linha.appendChild(texto);
      linha.appendChild(data);
      lista.appendChild(linha);
    });
    secao.appendChild(lista);
  }
  window.SGOAcompanhamento = Object.freeze({ CHAVE, listar, marcar, resumo, exibirHistorico });
})();
