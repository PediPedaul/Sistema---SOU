(function () {
  'use strict';
  const CHAVE = 'sgo:cidadaos:v1';
  const PARAMETROS = Object.freeze({ algoritmo: 'PBKDF2', hash: 'SHA-256', iteracoes: 600000 });
  const normalizarNome = valor =>
    String(valor ?? '')
      .trim()
      .replace(/\s+/g, ' ');
  const normalizarEmail = valor =>
    String(valor ?? '')
      .trim()
      .toLowerCase();
  const emailValido = valor =>
    valor.length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(valor);

  function validarRegistro(item) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !/^[a-f0-9]{32}$/.test(item.id) ||
      typeof item.nome !== 'string' ||
      !item.nome ||
      item.nome.length > 120 ||
      normalizarNome(item.nome) !== item.nome ||
      typeof item.email !== 'string' ||
      !emailValido(item.email) ||
      normalizarEmail(item.email) !== item.email ||
      typeof item.salt !== 'string' ||
      !/^[a-f0-9]{32}$/.test(item.salt) ||
      typeof item.credencialDerivada !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.credencialDerivada) ||
      item.algoritmo !== PARAMETROS.algoritmo ||
      item.hash !== PARAMETROS.hash ||
      item.iteracoes !== PARAMETROS.iteracoes ||
      typeof item.dataCriacao !== 'string' ||
      !Number.isFinite(Date.parse(item.dataCriacao))
    ) {
      throw new Error(
        'Os dados de uma conta estão inválidos ou incompatíveis. O armazenamento foi preservado.'
      );
    }
  }

  function lerBase() {
    let texto;
    try {
      texto = window.localStorage.getItem(CHAVE);
    } catch {
      throw new Error(
        'O navegador bloqueou as contas locais. Permita o armazenamento para continuar.'
      );
    }
    if (texto === null) return { versao: 1, cidadaos: [] };
    let base;
    try {
      base = JSON.parse(texto);
    } catch {
      throw new Error(
        'Não foi possível ler as contas salvas. Os dados foram preservados para recuperação.'
      );
    }
    if (!base || base.versao !== 1 || !Array.isArray(base.cidadaos)) {
      throw new Error('Formato de contas não reconhecido. Os dados foram preservados.');
    }
    base.cidadaos.forEach(validarRegistro);
    if (
      new Set(base.cidadaos.map(item => item.id)).size !== base.cidadaos.length ||
      new Set(base.cidadaos.map(item => item.email)).size !== base.cidadaos.length
    ) {
      throw new Error('Existem contas repetidas no armazenamento. Os dados foram preservados.');
    }
    return base;
  }

  const repositorio = Object.freeze({
    buscarPorEmail: email =>
      lerBase().cidadaos.find(item => item.email === normalizarEmail(email)) || null,
    buscarPorId: id => lerBase().cidadaos.find(item => item.id === id) || null,
    async inserir(dados) {
      // Lista explícita: senhas e confirmação nunca entram no armazenamento.
      const { id, nome, email, credencialDerivada, salt, algoritmo, hash, iteracoes, dataCriacao } =
        dados;
      const registro = {
        id,
        nome,
        email,
        credencialDerivada,
        salt,
        algoritmo,
        hash,
        iteracoes,
        dataCriacao
      };
      validarRegistro(registro);
      const gravar = () => {
        // Releitura após PBKDF2, dentro do lock, evita salvar uma base desatualizada.
        const base = lerBase();
        if (base.cidadaos.some(item => item.email === registro.email)) {
          const erro = new Error('Já existe uma conta com este e-mail. Faça login.');
          erro.campos = { email: erro.message };
          throw erro;
        }
        if (base.cidadaos.some(item => item.id === registro.id))
          throw new Error('Não foi possível gerar a identificação da conta. Tente novamente.');
        base.cidadaos.push(registro);
        try {
          window.localStorage.setItem(CHAVE, JSON.stringify(base));
        } catch {
          throw new Error(
            'Não foi possível salvar a conta. Verifique o espaço e a permissão de armazenamento.'
          );
        }
        return { ...registro };
      };
      if (window.navigator.locks) return window.navigator.locks.request(CHAVE, gravar);
      return gravar();
    }
  });
  window.SGOCidadaos = Object.freeze({
    repositorio,
    CHAVE,
    PARAMETROS,
    normalizarNome,
    normalizarEmail,
    emailValido
  });
})();
