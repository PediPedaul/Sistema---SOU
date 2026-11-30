(function () {
  'use strict';
  const auth = window.SGOCidadaoAuth;
  const porId = id => document.getElementById(id);
  const acesso = porId('cidadao-acesso');
  const identificacao = porId('cidadao-identificacao');
  const painel = porId('cidadao-painel');
  const sair = porId('cidadao-sair');
  const aviso = porId('cidadao-aviso');
  function atualizarCabecalho() {
    if (!acesso) return;
    try {
      const pessoa = auth.obterSessao();
      acesso.hidden = Boolean(pessoa);
      identificacao.hidden = !pessoa;
      painel.hidden = !pessoa;
      sair.hidden = !pessoa;
      identificacao.textContent = pessoa ? `Olá, ${pessoa.nome.split(' ')[0]}` : '';
      identificacao.title = pessoa ? pessoa.nome : '';
      aviso.hidden = true;
    } catch (erro) {
      acesso.hidden = false;
      identificacao.hidden = true;
      painel.hidden = true;
      sair.hidden = false; // Permite encerrar a sessão mesmo se a base de contas estiver corrompida.
      aviso.textContent = erro.message;
      aviso.hidden = false;
    }
  }
  if (sair)
    sair.addEventListener('click', () => {
      try {
        auth.sair();
        atualizarCabecalho();
        acesso.focus();
      } catch (erro) {
        aviso.textContent = erro.message;
        aviso.hidden = false;
      }
    });
  atualizarCabecalho();
  window.addEventListener('pageshow', atualizarCabecalho);
  window.addEventListener('sgo:cidadao-sessao', atualizarCabecalho);
  window.addEventListener('storage', evento => {
    if (
      evento.key === window.SGOCidadaos.CHAVE ||
      evento.key === auth.CHAVE_SESSAO ||
      evento.key === null
    )
      atualizarCabecalho();
  });

  const formulario = porId('conta-form');
  if (!formulario) return;
  const cadastro = document.body.dataset.conta === 'cadastro';
  // Somente este destino local é permitido; a URL não define um redirecionamento arbitrário.
  const voltarAoPainel = new URLSearchParams(window.location.search).get('retorno') === 'painel';
  const orientacao = porId('conta-orientacao');
  if (!cadastro && voltarAoPainel && orientacao) orientacao.hidden = false;
  const nomes = cadastro ? ['nome', 'email', 'senha', 'confirmacao'] : ['email', 'senha'];
  const campos = porId('conta-campos');
  const botao = porId('conta-enviar');
  const mensagem = porId('conta-mensagem');
  let ocupado = false;
  function avisar(texto) {
    mensagem.textContent = texto;
    mensagem.hidden = !texto;
  }
  function erroCampo(nome, texto) {
    porId(`conta-${nome}`).setAttribute('aria-invalid', String(Boolean(texto)));
    const erro = porId(`conta-${nome}-erro`);
    erro.textContent = texto;
    erro.hidden = !texto;
  }
  nomes.forEach(nome =>
    porId(`conta-${nome}`).addEventListener('input', () => {
      erroCampo(nome, '');
      avisar('');
    })
  );
  try {
    auth.verificarDisponibilidade();
  } catch (erro) {
    botao.disabled = true;
    avisar(erro.message);
  }
  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (ocupado || botao.disabled) return;
    ocupado = true;
    avisar('');
    nomes.forEach(nome => erroCampo(nome, ''));
    const dados = Object.fromEntries(nomes.map(nome => [nome, porId(`conta-${nome}`).value]));
    campos.disabled = true;
    botao.disabled = true;
    botao.textContent = cadastro ? 'Criando conta…' : 'Entrando…';
    formulario.setAttribute('aria-busy', 'true');
    let primeiroErro;
    try {
      if (cadastro) {
        await auth.cadastrar(dados);
        formulario.reset();
        formulario.hidden = true;
        porId('conta-sucesso').hidden = false;
        porId('conta-sucesso').focus();
      } else {
        await auth.entrar(dados);
        porId('conta-senha').value = '';
        atualizarCabecalho();
        window.location.assign(voltarAoPainel ? './minhas-ocorrencias.html' : './index.html');
      }
    } catch (erro) {
      avisar(erro.message);
      nomes.forEach(nome => {
        if (erro.campos?.[nome]) erroCampo(nome, erro.campos[nome]);
      });
      primeiroErro = nomes.find(nome => erro.campos?.[nome]);
    } finally {
      ocupado = false;
      campos.disabled = false;
      botao.disabled = false;
      botao.textContent = cadastro ? 'Criar conta' : 'Entrar';
      formulario.setAttribute('aria-busy', 'false');
      if (primeiroErro) porId(`conta-${primeiroErro}`).focus();
    }
  });
})();
