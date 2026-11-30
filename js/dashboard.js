(function () {
  'use strict';
  const DIAS_PENDENCIA = 7;
  const DIA = 86400000;
  const TAMANHOS = [10, 25, 50];
  const ORDENS = ['recentes', 'antigas', 'gravidade-desc', 'gravidade-asc', 'status', 'protocolo'];
  const normalizar = texto =>
    String(texto)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  function idade(item, agora = Date.now()) {
    return Math.max(0, Math.floor((agora - Date.parse(item.dataCriacao)) / DIA));
  }
  function antiga(item, agora) {
    return (
      !['Resolvida', 'Cancelada'].includes(item.status) && idade(item, agora) >= DIAS_PENDENCIA
    );
  }
  function contar(registros, campo, valores) {
    return valores.map(rotulo => ({
      rotulo,
      valor: registros.filter(item => item[campo] === rotulo).length
    }));
  }
  function analisar(registros, agora = Date.now()) {
    const total = registros.length;
    const status = contar(registros, 'status', window.SGO.STATUS);
    const resolvidas = registros.filter(item => item.status === 'Resolvida').length;
    return {
      total,
      status,
      tipos: contar(registros, 'tipo', window.SGO.TIPOS),
      gravidades: contar(registros, 'gravidade', window.SGO.GRAVIDADES),
      taxa: total ? (resolvidas / total) * 100 : null,
      prioridade: registros.filter(item => ['Alta', 'Urgente'].includes(item.gravidade)).length,
      aguardando: registros.filter(item => ['Recebida', 'Em análise'].includes(item.status)).length,
      antigas: registros.filter(item => antiga(item, agora)).length
    };
  }
  function dataLocal(valor) {
    if (!valor) return null;
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    if (!partes) throw new Error('Informe datas válidas para o período.');
    const [ano, mes, dia] = partes.slice(1).map(Number);
    const data = new Date(0);
    data.setFullYear(ano, mes - 1, dia);
    data.setHours(0, 0, 0, 0);
    if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia)
      throw new Error('Informe datas válidas para o período.');
    return data;
  }
  function selecionar(registros, criterios = {}) {
    const inicio = dataLocal(criterios.inicio);
    const fim = dataLocal(criterios.fim);
    if (inicio && fim && inicio > fim)
      throw new Error('A data inicial deve ser anterior ou igual à data final.');
    if (fim) fim.setDate(fim.getDate() + 1);
    const busca = normalizar((criterios.busca || '').trim());
    const filtrados = registros.filter(
      item =>
        (!criterios.status || item.status === criterios.status) &&
        (!criterios.tipo || item.tipo === criterios.tipo) &&
        (!criterios.gravidade || item.gravidade === criterios.gravidade) &&
        (!busca ||
          item.protocolo.toLowerCase().includes(busca.replace(/\s+/g, '')) ||
          normalizar(item.descricao).includes(busca)) &&
        (!inicio || Date.parse(item.dataCriacao) >= inicio.getTime()) &&
        (!fim || Date.parse(item.dataCriacao) < fim.getTime())
    );
    const ordem = ORDENS.includes(criterios.ordem) ? criterios.ordem : 'recentes';
    const protocolo = (a, b) =>
      a.protocolo.localeCompare(b.protocolo, 'pt-BR', { numeric: true }) ||
      a.id.localeCompare(b.id);
    const recente = (a, b) => Date.parse(b.dataCriacao) - Date.parse(a.dataCriacao);
    const gravidade = item => window.SGO.GRAVIDADES.indexOf(item.gravidade);
    const comparadores = {
      recentes: recente,
      antigas: (a, b) => -recente(a, b),
      'gravidade-desc': (a, b) => gravidade(b) - gravidade(a),
      'gravidade-asc': (a, b) => gravidade(a) - gravidade(b),
      status: (a, b) => window.SGO.STATUS.indexOf(a.status) - window.SGO.STATUS.indexOf(b.status),
      protocolo
    };
    return filtrados.sort(
      (a, b) =>
        comparadores[ordem](a, b) || (ordem === 'antigas' ? 0 : recente(a, b)) || protocolo(a, b)
    );
  }
  function paginar(registros, pagina = 1, tamanho = 10) {
    if (!TAMANHOS.includes(Number(tamanho))) tamanho = 10;
    tamanho = Number(tamanho);
    const totalPaginas = Math.ceil(registros.length / tamanho);
    const atual = totalPaginas
      ? Math.min(Math.max(1, Math.floor(Number(pagina) || 1)), totalPaginas)
      : 0;
    return {
      atual,
      totalPaginas,
      registros: atual ? registros.slice((atual - 1) * tamanho, atual * tamanho) : []
    };
  }
  function celulaCsv(valor) {
    let texto = typeof valor === 'number' ? String(valor).replace('.', ',') : String(valor ?? '');
    if (typeof valor !== 'number' && (/^\s*[=+\-@]/u.test(texto) || /^[\t\r\n]/.test(texto)))
      texto = "'" + texto;
    return '"' + texto.replace(/"/g, '""') + '"';
  }
  function exportarCsv(registros) {
    const data = valor => new Date(valor).toLocaleString('pt-BR', { hour12: false });
    const linhas = [
      [
        'Protocolo',
        'Tipo',
        'Gravidade',
        'Status',
        'Data de criação',
        'Última atualização',
        'Latitude',
        'Longitude'
      ],
      ...registros.map(item => [
        item.protocolo,
        item.tipo,
        item.gravidade,
        item.status,
        data(item.dataCriacao),
        data(item.dataAtualizacao),
        item.latitude,
        item.longitude
      ])
    ];
    return '\uFEFF' + linhas.map(linha => linha.map(celulaCsv).join(';')).join('\r\n') + '\r\n';
  }

  function iniciar({ porId, proteger, mensagem, badge, preencherOpcoes }) {
    const filtros = [
      'filtro-status',
      'filtro-tipo',
      'filtro-gravidade',
      'filtro-busca',
      'filtro-inicio',
      'filtro-fim'
    ];
    let registros = [],
      pagina = 1,
      versao = 0,
      disponivel = false,
      assinatura = '',
      exportando = false;
    const indicadores = {
      recebidas: 'Recebida',
      analise: 'Em análise',
      andamento: 'Em andamento',
      resolvidas: 'Resolvida',
      canceladas: 'Cancelada'
    };
    preencherOpcoes('filtro-status', window.SGO.STATUS);
    preencherOpcoes('filtro-tipo', window.SGO.TIPOS);
    preencherOpcoes('filtro-gravidade', window.SGO.GRAVIDADES);
    const criterios = () =>
      Object.fromEntries([
        ...filtros.map(id => [id.replace('filtro-', ''), porId(id).value]),
        ['ordem', porId('admin-ordem').value]
      ]);
    function texto(id, valor) {
      porId(id).textContent = valor;
    }
    texto('admin-antigas-rotulo', 'Pendentes há ' + DIAS_PENDENCIA + ' dias ou mais');
    texto('admin-limite-dias', String(DIAS_PENDENCIA));
    function grafico(id, valores) {
      const host = porId(id);
      host.replaceChildren();
      const maximo = Math.max(1, ...valores.map(item => item.valor));
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 100 ' + valores.length * 14);
      svg.setAttribute('height', String(valores.length * 40));
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      valores.forEach((item, indice) => {
        const barra = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        barra.setAttribute('x', '0');
        barra.setAttribute('y', String(indice * 14 + 3));
        barra.setAttribute('width', String((item.valor / maximo) * 100));
        barra.setAttribute('height', '8');
        svg.appendChild(barra);
      });
      const lista = document.createElement('dl');
      lista.className = 'chart-labels';
      valores.forEach(item => {
        const grupo = document.createElement('div');
        const rotulo = document.createElement('dt');
        rotulo.textContent = item.rotulo;
        const valor = document.createElement('dd');
        valor.textContent = String(item.valor);
        grupo.appendChild(rotulo);
        grupo.appendChild(valor);
        lista.appendChild(grupo);
      });
      host.appendChild(lista);
      host.appendChild(svg);
    }
    function atualizarAnalise(agora) {
      const analise = analisar(registros, agora);
      texto('admin-total', String(analise.total));
      for (const [id, status] of Object.entries(indicadores))
        texto('admin-' + id, String(analise.status.find(item => item.rotulo === status).valor));
      texto(
        'admin-taxa',
        analise.taxa === null
          ? '—'
          : analise.taxa.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
      );
      texto('admin-prioridade', String(analise.prioridade));
      texto('admin-aguardando', String(analise.aguardando));
      texto('admin-antigas', String(analise.antigas));
      grafico('grafico-status', analise.status);
      grafico('grafico-tipos', analise.tipos);
      grafico('grafico-gravidades', analise.gravidades);
      texto(
        'admin-analise-vazia',
        registros.length
          ? ''
          : 'Nenhuma ocorrência cadastrada. Os gráficos apresentam zero registros.'
      );
    }
    function avisoPeriodo(erro = '') {
      texto('admin-periodo-erro', erro);
      porId('admin-periodo-erro').hidden = !erro;
      for (const id of ['filtro-inicio', 'filtro-fim'])
        porId(id).setAttribute('aria-invalid', String(Boolean(erro)));
    }
    function renderizar(agora = new Date().getTime()) {
      if (!proteger()) return;
      let encontrados = [];
      let erro = '';
      try {
        encontrados = selecionar(registros, criterios());
      } catch (falha) {
        erro = falha.message;
      }
      avisoPeriodo(erro);
      const resultado = paginar(encontrados, pagina, porId('admin-tamanho').value);
      pagina = resultado.atual || 1;
      const corpo = porId('admin-linhas');
      corpo.replaceChildren();
      resultado.registros.forEach(item => {
        const linha = document.createElement('tr');
        [
          item.protocolo,
          item.tipo,
          item.gravidade,
          new Date(item.dataCriacao).toLocaleDateString('pt-BR')
        ].forEach((valor, indice) => {
          const celula = document.createElement('td');
          celula.textContent = valor;
          if (
            (indice === 2 && item.gravidade === 'Urgente') ||
            (indice === 3 && antiga(item, agora))
          ) {
            const destaque = document.createElement('span');
            destaque.className = 'priority-note';
            destaque.textContent =
              indice === 2 ? 'Prioridade urgente' : 'Pendente há ' + idade(item, agora) + ' dias';
            celula.appendChild(destaque);
          }
          linha.appendChild(celula);
        });
        const status = document.createElement('td'),
          selo = document.createElement('span');
        badge(selo, item.status);
        status.appendChild(selo);
        linha.appendChild(status);
        const acoes = document.createElement('td'),
          link = document.createElement('a');
        link.href = 'ocorrencia.html?id=' + encodeURIComponent(item.id);
        link.className = 'table-action';
        link.textContent = 'Visualizar / Editar';
        link.setAttribute('aria-label', 'Visualizar ou editar ' + item.protocolo);
        acoes.appendChild(link);
        linha.appendChild(acoes);
        corpo.appendChild(linha);
      });
      texto(
        'admin-contagem',
        disponivel
          ? encontrados.length + ' de ' + registros.length + ' ocorrências'
          : 'Dados indisponíveis.'
      );
      texto('admin-pagina', 'Página ' + resultado.atual + ' de ' + resultado.totalPaginas);
      porId('admin-anterior').disabled = !disponivel || resultado.atual <= 1;
      porId('admin-proxima').disabled = !disponivel || resultado.atual >= resultado.totalPaginas;
      porId('admin-exportar').disabled =
        !disponivel || Boolean(erro) || !encontrados.length || exportando;
      porId('admin-vazio').hidden = !disponivel || Boolean(erro) || encontrados.length > 0;
      texto(
        'admin-vazio',
        registros.length
          ? 'Nenhuma ocorrência encontrada com os filtros selecionados.'
          : 'Nenhuma ocorrência cadastrada.'
      );
    }
    function falhar(erro) {
      registros = [];
      disponivel = false;
      assinatura = '';
      renderizar();
      ['total', ...Object.keys(indicadores), 'taxa', 'prioridade', 'aguardando', 'antigas'].forEach(
        id => texto('admin-' + id, '—')
      );
      ['grafico-status', 'grafico-tipos', 'grafico-gravidades'].forEach(id =>
        porId(id).replaceChildren()
      );
      texto('admin-analise-vazia', 'Análise indisponível. Os dados não foram alterados.');
      mensagem(erro.message, true);
    }
    async function carregar() {
      if (!proteger()) return;
      const atual = ++versao;
      try {
        const dados = await window.SGO.repositorio.listar();
        if (atual !== versao || !proteger()) return;
        const agora = new Date().getTime();
        const novaAssinatura = JSON.stringify([
          dados,
          dados.map(item => (antiga(item, agora) ? idade(item, agora) : null))
        ]);
        if (disponivel && assinatura === novaAssinatura) return;
        registros = dados;
        disponivel = true;
        assinatura = novaAssinatura;
        atualizarAnalise(agora);
        mensagem('');
        renderizar(agora);
      } catch (erro) {
        if (atual === versao && proteger()) falhar(erro);
      }
    }
    const redefinirPagina = () => {
      pagina = 1;
      renderizar();
    };
    filtros.forEach(id =>
      porId(id).addEventListener(id === 'filtro-busca' ? 'input' : 'change', redefinirPagina)
    );
    porId('admin-filtros').addEventListener('submit', e => {
      e.preventDefault();
      redefinirPagina();
    });
    for (const id of ['admin-ordem', 'admin-tamanho'])
      porId(id).addEventListener('change', redefinirPagina);
    porId('limpar-filtros').addEventListener('click', () => {
      filtros.forEach(id => {
        porId(id).value = '';
      });
      porId('admin-ordem').value = 'recentes';
      porId('admin-tamanho').value = '10';
      redefinirPagina();
    });
    porId('admin-anterior').addEventListener('click', () => {
      if (pagina > 1) {
        --pagina;
        renderizar();
      }
    });
    porId('admin-proxima').addEventListener('click', () => {
      if (porId('admin-proxima').disabled) return;
      ++pagina;
      renderizar();
    });
    porId('admin-exportar').addEventListener('click', async () => {
      if (exportando || !proteger() || !disponivel) return;
      exportando = true;
      porId('admin-exportar').disabled = true;
      try {
        // Releitura: exporta o estado persistido mais recente, com os filtros atuais.
        const dados = await window.SGO.repositorio.listar();
        if (!proteger()) return;
        const selecionados = selecionar(dados, criterios());
        if (!selecionados.length)
          throw new Error('Nenhuma ocorrência corresponde aos filtros para exportar.');
        const url = URL.createObjectURL(
          new Blob([exportarCsv(selecionados)], { type: 'text/csv;charset=utf-8' })
        );
        const link = document.createElement('a');
        link.href = url;
        link.download =
          'sou-relatorio-ocorrencias-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(link);
        try {
          link.click();
        } finally {
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        mensagem(
          'Relatório gerado com ' +
            selecionados.length +
            ' ocorrências de todas as páginas filtradas.'
        );
      } catch (erro) {
        if (proteger()) mensagem(erro.message, true);
      } finally {
        exportando = false;
        if (proteger()) renderizar();
      }
    });
    window.addEventListener('storage', e => {
      if (e.key === window.SGO.CHAVE || e.key === null) return carregar();
    });
    window.addEventListener('pageshow', e => {
      if (e.persisted) return carregar();
    });
    window.addEventListener('focus', carregar);
    window.addEventListener('pagehide', () => {
      ++versao;
    });
    carregar();
  }
  window.SGODashboard = Object.freeze({
    DIAS_PENDENCIA,
    idade,
    antiga,
    analisar,
    selecionar,
    paginar,
    celulaCsv,
    exportarCsv,
    iniciar
  });
})();
