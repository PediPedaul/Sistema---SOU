(function () {
  'use strict';
  const raiz = document.body.dataset.root || '.';
  const pagina = document.body.dataset.page;
  const visualInstitucional = [
    'inicio',
    'nova',
    'consulta',
    'mapa',
    'conta',
    'painel',
    'admin'
  ].includes(pagina);
  const links = [
    ['inicio', 'index.html', 'Início'],
    ['nova', 'nova-ocorrencia.html', 'Registrar'],
    ['consulta', 'consultar.html', 'Consultar'],
    ['mapa', 'mapa.html', 'Mapa'],
    ['admin', 'admin/login.html', 'Área administrativa']
  ];
  const header = document.querySelector('[data-header]');
  if (header) {
    header.innerHTML = `<div class="header-inner container">
      <a class="brand" href="${raiz}/index.html" aria-label="Ocorrências Urbanas — Início">
        ${visualInstitucional ? `<svg class="brand-emblem" viewBox="0 0 32 40" width="32" height="40" aria-hidden="true"><path d="M2 2h28v23c0 6-7 11-14 14C9 36 2 31 2 25Z M16 2v36 M2 20h28 M6 16V9h6v7 M20 16V6h6v10 M6 25l6 6 M6 30l6 5 M20 25h6m-6 5h4"/></svg><strong class="brand-monogram">SOU</strong><span class="brand-description">Sistema de<br>Ocorrências Urbanas</span>` : `<img src="${raiz}/assets/marca.svg" width="43" height="43" alt=""><span><strong>Ocorrências Urbanas</strong><small>SISTEMA DE GESTÃO MUNICIPAL</small></span>`}
      </a>
      <button class="menu-toggle" type="button" aria-controls="navegacao" aria-expanded="false">☰ Menu</button>
      <nav class="nav" id="navegacao" aria-label="Navegação principal">
        ${links.map(([id, caminho, titulo]) => `<a href="${raiz}/${caminho}" ${id === 'admin' ? 'class="admin-link"' : ''} ${id === pagina ? 'aria-current="page"' : ''}>${visualInstitucional && id === 'nova' ? 'Registrar Ocorrência' : visualInstitucional && id === 'admin' ? 'Administração' : titulo}</a>`).join('')}
      </nav>
      ${visualInstitucional && pagina !== 'admin' ? `<div class="citizen-account"><a id="cidadao-acesso" class="landing-access" href="${raiz}/login.html" ${document.body.dataset.conta === 'login' ? 'aria-current="page"' : ''}>Entrar<span class="visually-hidden"> como cidadão</span></a><span id="cidadao-identificacao" class="citizen-name" hidden></span><a id="cidadao-painel" class="citizen-panel" href="${raiz}/minhas-ocorrencias.html" ${pagina === 'painel' ? 'aria-current="page"' : ''} hidden>Meu Painel</a><div id="cidadao-notificacoes" class="notification-host" hidden></div><button id="cidadao-sair" class="citizen-logout" type="button" hidden>Sair<span class="visually-hidden"> da conta cidadã</span></button></div><p id="cidadao-aviso" class="citizen-notice" role="status" hidden></p>` : ''}
    </div>`;
    const botao = header.querySelector('.menu-toggle');
    const nav = header.querySelector('.nav');
    function fecharMenu() {
      botao.setAttribute('aria-expanded', 'false');
      nav.classList.remove('is-open');
    }
    botao.addEventListener('click', () => {
      const aberto = botao.getAttribute('aria-expanded') !== 'true';
      botao.setAttribute('aria-expanded', String(aberto));
      nav.classList.toggle('is-open', aberto);
    });
    header.addEventListener('keydown', evento => {
      if (evento.key === 'Escape' && botao.getAttribute('aria-expanded') === 'true') {
        fecharMenu();
        botao.focus();
      }
    });
    window
      .matchMedia(visualInstitucional ? '(min-width: 1101px)' : '(min-width: 761px)')
      .addEventListener('change', fecharMenu);
  }
  const footer = document.querySelector('[data-footer]');
  if (footer) {
    footer.innerHTML = `<div class="footer-inner container"><p><strong>Sistema de Gestão de Ocorrências Urbanas</strong>Projeto acadêmico · Participação cidadã e cuidado com a cidade.</p><a href="${raiz}/admin/login.html">Área administrativa <span aria-hidden="true">↗</span></a></div>`;
  }

  // Recuperação contextual: nenhum conteúdo bruto ou dado de conta é exibido na página.
  const principal = document.querySelector('main');
  let recuperacao;
  let textoRecuperacao;
  let exportar;
  let acessoRecuperacao;
  function atualizarRecuperacao() {
    const estado = window.SGO.obterIntegridade();
    if (!principal || (!recuperacao && !estado.mensagem)) return;
    if (!recuperacao) {
      recuperacao = document.createElement('section');
      recuperacao.className = 'visual-message is-error';
      recuperacao.setAttribute('aria-label', 'Integridade dos dados de ocorrências');
      textoRecuperacao = document.createElement('p');
      textoRecuperacao.setAttribute('role', 'status');
      exportar = document.createElement('button');
      exportar.type = 'button';
      exportar.className = 'button button-secondary';
      exportar.textContent = 'Exportar cópia de recuperação (JSON)';
      acessoRecuperacao = document.createElement('a');
      acessoRecuperacao.href = `${raiz}/admin/login.html`;
      acessoRecuperacao.textContent =
        'Acessar administração para exportar uma cópia de recuperação';
      recuperacao.appendChild(textoRecuperacao);
      recuperacao.appendChild(exportar);
      recuperacao.appendChild(acessoRecuperacao);
      principal.insertBefore(recuperacao, principal.firstChild);
      exportar.addEventListener('click', async () => {
        exportar.disabled = true;
        try {
          const json = await window.SGO.repositorio.exportarRecuperacao();
          const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = 'sou-recuperacao-ocorrencias.json';
          recuperacao.appendChild(link);
          try {
            link.click();
          } finally {
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        } catch {
          textoRecuperacao.textContent =
            'Não foi possível exportar. Confira a sessão administrativa e a permissão de armazenamento. Os dados originais não foram alterados.';
        } finally {
          exportar.disabled = false;
        }
      });
    }
    let admin = false;
    try {
      admin = pagina === 'admin' && window.sessionStorage.getItem('sgo:adminLogado') === 'true';
    } catch {
      // Sem sessão legível, mantém somente a orientação de acesso administrativo.
    }
    recuperacao.hidden = !estado.mensagem;
    textoRecuperacao.textContent =
      estado.mensagem +
      (estado.parcial
        ? ' A exibição e os indicadores são parciais: somente registros válidos e sem identidades repetidas estão disponíveis.'
        : '');
    exportar.hidden = !estado.exportavel || !admin;
    acessoRecuperacao.hidden = !estado.exportavel || admin;
  }
  window.addEventListener('sgo:integridade', atualizarRecuperacao);

  async function atualizarIndicadores() {
    const aviso = document.querySelector('[data-storage-error]');
    try {
      const registros = await window.SGO.repositorio.inicializar();
      const totais = {
        total: registros.length,
        andamento: registros.filter(item => item.status === 'Em andamento').length,
        resolvidas: registros.filter(item => item.status === 'Resolvida').length
      };
      document.querySelectorAll('[data-stat]').forEach(elemento => {
        elemento.textContent = new Intl.NumberFormat('pt-BR').format(totais[elemento.dataset.stat]);
      });
      if (aviso) aviso.hidden = true;
    } catch (erro) {
      document.querySelectorAll('[data-stat]').forEach(elemento => {
        elemento.textContent = '—';
      });
      if (aviso) {
        aviso.textContent = erro.message;
        aviso.hidden = false;
      }
    } finally {
      atualizarRecuperacao();
    }
  }
  atualizarIndicadores();
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) atualizarIndicadores();
  });
  window.addEventListener('storage', evento => {
    if (evento.key === window.SGO.CHAVE || evento.key === null) atualizarIndicadores();
  });
})();
