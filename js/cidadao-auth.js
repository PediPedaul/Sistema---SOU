(function () {
  'use strict';
  const contas = window.SGOCidadaos;
  const CHAVE_SESSAO = 'sgo:cidadaoSessao:v1';
  const INVALIDAS = 'E-mail ou senha inválidos. Confira os dados e tente novamente.';
  let versaoSessao = 0;
  function notificarSessao() {
    if (typeof window.dispatchEvent === 'function')
      window.dispatchEvent(new Event('sgo:cidadao-sessao'));
  }
  const publico = item => ({ id: item.id, nome: item.nome });
  const hexadecimal = bytes =>
    Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

  function verificarDisponibilidade() {
    if (
      !window.crypto?.getRandomValues ||
      !window.crypto?.subtle?.importKey ||
      !window.crypto?.subtle?.deriveBits
    ) {
      throw new Error(
        'Web Crypto indisponível. Abra o sistema em HTTPS ou pelo Live Server em localhost/127.0.0.1, usando um navegador compatível. Nenhuma senha será salva.'
      );
    }
  }
  function falharCampos(campos) {
    if (Object.keys(campos).length) {
      const erro = new Error('Revise os campos indicados para continuar.');
      erro.campos = campos;
      throw erro;
    }
  }
  function validarCadastro(dados) {
    const nome = contas.normalizarNome(dados.nome);
    const email = contas.normalizarEmail(dados.email);
    const campos = {};
    if (!nome) campos.nome = 'Informe seu nome completo.';
    else if (nome.length > 120) campos.nome = 'Use até 120 caracteres para o nome.';
    if (!email) campos.email = 'Informe seu e-mail.';
    else if (!contas.emailValido(email))
      campos.email = 'Informe um e-mail válido, como nome@exemplo.com.';
    if (typeof dados.senha !== 'string' || !dados.senha.trim()) campos.senha = 'Informe uma senha.';
    else if (dados.senha.length < 8) campos.senha = 'A senha deve ter pelo menos oito caracteres.';
    else if (dados.senha.length > 1024)
      campos.senha = 'A senha deve ter no máximo 1024 caracteres.';
    if (!dados.confirmacao) campos.confirmacao = 'Confirme sua senha.';
    else if (dados.confirmacao !== dados.senha)
      campos.confirmacao = 'A confirmação deve ser igual à senha.';
    falharCampos(campos);
    return { nome, email };
  }
  async function derivar(senha, salt) {
    verificarDisponibilidade();
    try {
      const chave = await window.crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(senha),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await window.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          hash: contas.PARAMETROS.hash,
          iterations: contas.PARAMETROS.iteracoes,
          salt
        },
        chave,
        256
      );
      return hexadecimal(new Uint8Array(bits));
    } catch {
      throw new Error(
        'Não foi possível processar a senha com Web Crypto. Tente novamente em um navegador compatível.'
      );
    }
  }
  function aleatorio() {
    verificarDisponibilidade();
    return window.crypto.getRandomValues(new Uint8Array(16));
  }
  function iguais(a, b) {
    let diferenca = a.length ^ b.length;
    for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diferenca === 0;
  }
  function removerSessao() {
    try {
      window.sessionStorage.removeItem(CHAVE_SESSAO);
    } catch {
      throw new Error(
        'Não foi possível encerrar a sessão cidadã. Verifique a permissão de sessionStorage.'
      );
    }
  }
  const auth = {
    CHAVE_SESSAO,
    verificarDisponibilidade,
    validarCadastro,
    async cadastrar(dados) {
      const { nome, email } = validarCadastro(dados);
      verificarDisponibilidade();
      const salt = aleatorio();
      const credencialDerivada = await derivar(dados.senha, salt);
      const registro = await contas.repositorio.inserir({
        id: hexadecimal(aleatorio()),
        nome,
        email,
        salt: hexadecimal(salt),
        credencialDerivada,
        ...contas.PARAMETROS,
        dataCriacao: new Date().toISOString()
      });
      return publico(registro);
    },
    async entrar(dados) {
      const email = contas.normalizarEmail(dados.email);
      const campos = {};
      if (!email) campos.email = 'Informe seu e-mail.';
      if (typeof dados.senha !== 'string' || !dados.senha) campos.senha = 'Informe sua senha.';
      falharCampos(campos);
      if (!contas.emailValido(email) || dados.senha.length > 1024) throw new Error(INVALIDAS);
      verificarDisponibilidade();
      const versao = ++versaoSessao;
      const registro = contas.repositorio.buscarPorEmail(email);
      // Também deriva para e-mail inexistente; a mensagem não revela qual campo falhou.
      const salt = registro
        ? Uint8Array.from(registro.salt.match(/../g), par => parseInt(par, 16))
        : new Uint8Array(16);
      const verificador = await derivar(dados.senha, salt);
      if (versao !== versaoSessao)
        throw new Error('A tentativa de login foi cancelada. Tente novamente.');
      if (!registro || !iguais(verificador, registro.credencialDerivada))
        throw new Error(INVALIDAS);
      // Confere se a conta ainda existe antes de abrir a sessão.
      const atual = contas.repositorio.buscarPorId(registro.id);
      if (
        !atual ||
        atual.credencialDerivada !== registro.credencialDerivada ||
        atual.salt !== registro.salt
      )
        throw new Error(INVALIDAS);
      try {
        window.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({ cidadaoId: atual.id }));
      } catch {
        throw new Error(
          'Não foi possível iniciar a sessão cidadã. Permita sessionStorage e tente novamente.'
        );
      }
      notificarSessao();
      return publico(atual);
    },
    obterSessao() {
      let texto;
      try {
        texto = window.sessionStorage.getItem(CHAVE_SESSAO);
      } catch {
        throw new Error(
          'Não foi possível consultar a sessão cidadã. Verifique a permissão de sessionStorage.'
        );
      }
      if (texto === null) return null;
      let sessao;
      try {
        sessao = JSON.parse(texto);
      } catch {
        removerSessao();
        return null;
      }
      if (
        !sessao ||
        typeof sessao.cidadaoId !== 'string' ||
        !/^[a-f0-9]{32}$/.test(sessao.cidadaoId)
      ) {
        removerSessao();
        return null;
      }
      const registro = contas.repositorio.buscarPorId(sessao.cidadaoId);
      if (!registro) {
        removerSessao();
        return null;
      }
      return publico(registro);
    },
    sair() {
      ++versaoSessao;
      removerSessao();
      notificarSessao();
    }
  };
  window.SGOCidadaoAuth = Object.freeze(auth);
})();
