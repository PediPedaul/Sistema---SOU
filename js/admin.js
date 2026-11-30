(function () {
  'use strict';
  const pagina = document.body.dataset.admin;
  if (!pagina) return;
  const porId = id => document.getElementById(id);
  const CHAVE_SESSAO = 'sgo:adminLogado';
  const conteudo = porId('admin-conteudo');
  const galeria = window.SGOAnexosUI?.criarGaleria(porId('admin-fotos'));
  const classesStatus = {
    'Recebida': 'status-recebida',
    'Em análise': 'status-analise',
    'Em andamento': 'status-andamento',
    'Resolvida': 'status-resolvida',
    'Cancelada': 'status-cancelada'
  };

  function mensagem(texto, erro = false, id = 'admin-mensagem') {
    const elemento = porId(id);
    elemento.textContent = texto;
    elemento.hidden = !texto;
    elemento.classList.toggle('is-error', erro);
  }

  // SOMENTE DEMONSTRAÇÃO ACADÊMICA. A flag no cliente não protege os dados.
  // Na migração, substituir credenciais fixas e sessionStorage por Supabase Auth + RLS.
  // Nenhuma senha ou informação sensível é persistida.
  function autenticado() {
    return window.sessionStorage.getItem(CHAVE_SESSAO) === 'true';
  }
  function proteger() {
    try {
      if (autenticado()) return true;
      galeria?.limpar();
      conteudo.hidden = true;
      window.location.replace('login.html');
    } catch {
      galeria?.limpar();
      conteudo.hidden = true;
      mensagem(
        'O navegador bloqueou o armazenamento da sessão. Permita sessionStorage e recarregue a página.',
        true
      );
    }
    return false;
  }
  function preencherOpcoes(id, valores) {
    valores.forEach(valor => {
      const opcao = document.createElement('option');
      opcao.value = valor;
      opcao.textContent = valor;
      porId(id).appendChild(opcao);
    });
  }
  function badge(elemento, status) {
    elemento.textContent = status;
    elemento.className = `status-badge ${classesStatus[status] || ''}`;
  }

  if (pagina === 'login') {
    try {
      if (autenticado()) {
        window.location.replace('dashboard.html');
        return;
      }
    } catch {
      mensagem(
        'O navegador bloqueou o armazenamento da sessão. Permita sessionStorage para entrar.',
        true
      );
    }
    porId('admin-login').addEventListener('submit', evento => {
      evento.preventDefault();
      const usuario = porId('admin-usuario');
      const senha = porId('admin-senha');
      const valido = usuario.value.trim() === 'admin' && senha.value === 'admin123';
      usuario.setAttribute('aria-invalid', String(!valido));
      senha.setAttribute('aria-invalid', String(!valido));
      if (!valido) {
        mensagem('Usuário ou senha incorretos. Confira os dados e tente novamente.', true);
        senha.focus();
        return;
      }
      try {
        window.sessionStorage.setItem(CHAVE_SESSAO, 'true');
        senha.value = '';
        window.location.replace('dashboard.html');
      } catch {
        mensagem(
          'Não foi possível iniciar a sessão. Verifique a permissão de armazenamento do navegador.',
          true
        );
      }
    });
    return;
  }

  if (!proteger()) return;
  conteudo.hidden = false;
  porId('admin-sair').addEventListener('click', () => {
    try {
      window.sessionStorage.removeItem(CHAVE_SESSAO);
      galeria?.limpar();
      conteudo.hidden = true;
      window.location.replace('login.html');
    } catch {
      mensagem(
        'Não foi possível encerrar a sessão. Verifique a permissão de armazenamento e tente novamente.',
        true
      );
    }
  });

  if (pagina === 'dashboard') iniciarDashboard();
  if (pagina === 'ocorrencia') iniciarEdicao();

  function iniciarDashboard() {
    window.SGODashboard.iniciar({ porId, proteger, mensagem, badge, preencherOpcoes });
  }

  function iniciarEdicao() {
    const id = new URLSearchParams(window.location.search).get('id');
    const formulario = porId('admin-edicao');
    const status = porId('editar-status');
    const resposta = porId('editar-resposta');
    let registro = null;
    let mapa = null;
    let salvando = false;
    let alterado = false;
    let versao = 0;
    preencherOpcoes('editar-status', window.SGO.STATUS);
    const contar = () => {
      porId('resposta-contagem').textContent = `${resposta.value.length} / 5000`;
    };

    function exibir(item) {
      registro = item;
      galeria?.carregar(item);
      window.SGOAcompanhamento?.exibirHistorico(porId('admin-historico'), item);
      porId('admin-detalhes').hidden = false;
      ['protocolo', 'tipo', 'gravidade', 'descricao', 'latitude', 'longitude'].forEach(campo => {
        porId(`admin-${campo}`).textContent = String(item[campo]);
      });
      ['dataCriacao', 'dataAtualizacao'].forEach(campo => {
        porId(`admin-${campo}`).textContent = new Date(item[campo]).toLocaleString('pt-BR');
        porId(`admin-${campo}`).setAttribute('datetime', item[campo]);
      });
      badge(porId('admin-status-atual'), item.status);
      status.value = item.status;
      resposta.value = item.resposta;
      contar();
      alterado = false;
      try {
        if (!mapa)
          mapa = window.SGOMapa.criarGeral(porId('admin-mapa'), (texto, falha) => {
            porId('admin-mapa-aviso').textContent = texto;
            porId('admin-mapa-aviso').classList.toggle('is-error', falha);
          });
        mapa.atualizar([item]);
      } catch {
        porId('admin-mapa-aviso').textContent =
          'Mapa indisponível. Verifique a conexão. Você ainda pode consultar as coordenadas e salvar o atendimento.';
        porId('admin-mapa-aviso').classList.add('is-error');
      }
    }

    async function carregar() {
      if (!proteger() || salvando) return;
      if (alterado) {
        if (registro) galeria?.carregar(registro);
        mensagem(
          'Há alterações não salvas. Salve antes de sair ou recarregue para obter a versão armazenada.'
        );
        return;
      }
      const atual = ++versao;
      try {
        if (!id)
          throw new Error(
            'Nenhuma ocorrência foi informada. Volte ao painel e selecione um registro.'
          );
        const item = await window.SGO.repositorio.buscarPorId(id);
        if (atual !== versao || !proteger()) return;
        if (!item)
          throw new Error(
            'Ocorrência não encontrada. Volte ao painel e selecione um registro válido.'
          );
        mensagem('');
        exibir(item);
      } catch (erro) {
        if (atual !== versao) return;
        registro = null;
        galeria?.limpar();
        porId('admin-detalhes').hidden = true;
        mensagem(erro.message, true);
      }
    }
    [status, resposta].forEach(elemento =>
      elemento.addEventListener('input', () => {
        alterado = true;
        ++versao;
        contar();
        mensagem('', false, 'edicao-mensagem');
      })
    );
    formulario.addEventListener('submit', async evento => {
      evento.preventDefault();
      if (salvando || !registro || !proteger()) return;
      if (!window.SGO.STATUS.includes(status.value) || resposta.value.length > 5000) {
        mensagem(
          'Selecione um status válido e limite a resposta a 5000 caracteres.',
          true,
          'edicao-mensagem'
        );
        return;
      }
      const mudancas = { status: status.value, resposta: resposta.value.trim() };
      salvando = true;
      ++versao;
      porId('admin-campos').disabled = true;
      porId('admin-salvar').textContent = 'Salvando…';
      formulario.setAttribute('aria-busy', 'true');
      try {
        const salvo = await window.SGO.repositorio.atualizar(id, mudancas, registro);
        if (!proteger()) return;
        exibir(salvo);
        mensagem('');
        mensagem(
          'Alterações salvas com sucesso. O status e a resposta já estão disponíveis na consulta pública.',
          false,
          'edicao-mensagem'
        );
      } catch (erro) {
        mensagem(erro.message, true, 'edicao-mensagem');
      } finally {
        salvando = false;
        porId('admin-campos').disabled = false;
        porId('admin-salvar').textContent = 'Salvar alterações';
        formulario.setAttribute('aria-busy', 'false');
      }
    });
    window.addEventListener('storage', evento => {
      if (evento.key === window.SGO.CHAVE || evento.key === null) return carregar();
    });
    window.addEventListener('pageshow', evento => {
      if (evento.persisted) return carregar();
    });
    window.addEventListener('focus', proteger);
    carregar();
  }
})();
