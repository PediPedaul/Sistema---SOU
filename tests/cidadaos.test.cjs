// Web Crypto real; DOM, navegação e armazenamento isolados em memória.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, pbkdf2Sync } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const CHAVE = 'sgo:cidadaos:v1';
const SESSAO = 'sgo:cidadaoSessao:v1';
const dados = {
  nome: '  João   da Silva  ',
  email: ' JOAO@Exemplo.com ',
  senha: 'Senha teste 123',
  confirmacao: 'Senha teste 123'
};

class Elemento {
  constructor() {
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.eventos = {};
    this.attributes = {};
    this.children = [];
    this.dataset = {};
    const classes = new Set();
    this.classList = {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, valor) => (valor ? classes.add(c) : classes.delete(c))
    };
  }
  addEventListener(tipo, fn) {
    (this.eventos[tipo] ||= []).push(fn);
  }
  async emitir(tipo, dados = {}) {
    for (const fn of this.eventos[tipo] || [])
      await fn({ target: this, preventDefault() {}, ...dados });
  }
  setAttribute(chave, valor) {
    this.attributes[chave] = valor;
  }
  getAttribute(chave) {
    return this.attributes[chave];
  }
  removeAttribute(chave) {
    delete this.attributes[chave];
  }
  appendChild(item) {
    this.children.push(item);
  }
  replaceChildren(...items) {
    this.children = items;
  }
  removeChild(item) {
    this.children.splice(this.children.indexOf(item), 1);
    return item;
  }
  insertBefore(item, referencia) {
    if (this.children.includes(item)) this.removeChild(item);
    this.children.splice(
      referencia ? this.children.indexOf(referencia) : this.children.length,
      0,
      item
    );
    return item;
  }
  focus() {
    this.focado = true;
  }
}

function ambiente({
  pagina,
  disco = new Map(),
  sessao = new Map(),
  falhas = {},
  crypto = webcrypto,
  locks,
  busca = ''
} = {}) {
  const elementos = {};
  const lerElementos = html => {
    for (const [, tag, id] of html.matchAll(/(<[^>]+\bid="([^"]+)"[^>]*>)/g)) {
      const el = (elementos[id] = new Elemento());
      el.hidden = /\bhidden\b/.test(tag);
      el.disabled = /\bdisabled\b/.test(tag);
      el.maxLength = Number(/maxlength="(\d+)"/.exec(tag)?.[1] || -1);
      const href = /href="([^"]+)"/.exec(tag)?.[1];
      if (href) el.href = href;
    }
  };
  const html = pagina ? fs.readFileSync(path.join(raiz, pagina), 'utf8') : '';
  lerElementos(html);
  if (elementos['conta-form'])
    elementos['conta-form'].reset = () => {
      for (const nome of ['nome', 'email', 'senha', 'confirmacao'])
        if (elementos[`conta-${nome}`]) elementos[`conta-${nome}`].value = '';
    };
  const header = new Elemento(),
    footer = new Elemento(),
    menu = new Elemento(),
    nav = new Elemento(),
    media = new Elemento();
  Object.defineProperty(header, 'innerHTML', {
    set(valor) {
      this.html = valor;
      lerElementos(valor);
    },
    get() {
      return this.html;
    }
  });
  header.querySelector = seletor => (seletor === '.menu-toggle' ? menu : nav);
  const document = {
    body: {
      dataset: {
        root: '.',
        page: /data-page="([^"]+)"/.exec(html)?.[1],
        conta: /data-conta="([^"]+)"/.exec(html)?.[1]
      }
    },
    getElementById: id => elementos[id] || null,
    createElement: tag => Object.assign(new Elemento(), { tagName: tag }),
    querySelector: seletor =>
      ({ '[data-header]': header, '[data-footer]': footer })[seletor] || null,
    querySelectorAll: () => []
  };
  const armazenar = (mapa, prefixo) => ({
    getItem(chave) {
      if (falhas[prefixo + 'Read']) throw Error('SecurityError');
      return mapa.get(chave) ?? null;
    },
    setItem(chave, valor) {
      if (falhas[prefixo + 'Write']) throw Error('QuotaExceededError');
      mapa.set(chave, valor);
    },
    removeItem(chave) {
      if (falhas[prefixo + 'Remove']) throw Error('SecurityError');
      mapa.delete(chave);
    }
  });
  const eventos = new Elemento(),
    redirecionamentos = [];
  const window = {
    crypto,
    navigator: { locks },
    localStorage: armazenar(disco, 'local'),
    sessionStorage: armazenar(sessao, 'session'),
    addEventListener: eventos.addEventListener.bind(eventos),
    matchMedia: () => media,
    dispatchEvent(evento) {
      for (const fn of eventos.eventos[evento.type] || []) fn(evento);
      return true;
    },
    location: {
      search: busca,
      assign: destino => redirecionamentos.push(destino),
      replace: destino => redirecionamentos.push(destino)
    }
  };
  const contexto = vm.createContext({ window, document, TextEncoder, URLSearchParams, Event });
  const scripts = pagina
    ? [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m =>
        path.resolve(raiz, path.dirname(pagina), m[1])
      )
    : ['storage', 'cidadaos-storage', 'cidadao-auth'].map(nome => path.join(raiz, `js/${nome}.js`));
  for (const file of scripts)
    vm.runInContext(fs.readFileSync(file, 'utf8'), contexto, { filename: file });
  return {
    acompanhamento: window.SGOAcompanhamento,
    auth: window.SGOCidadaoAuth,
    repo: window.SGOCidadaos.repositorio,
    ocorrencias: window.SGO.repositorio,
    disco,
    sessao,
    elementos,
    eventos,
    header,
    menu,
    nav,
    falhas,
    redirecionamentos,
    preencher: (valores = dados) =>
      Object.entries(valores).forEach(([nome, valor]) => {
        if (elementos[`conta-${nome}`]) elementos[`conta-${nome}`].value = valor;
      }),
    enviar: () => elementos['conta-form'].emitir('submit'),
    pronto: () => new Promise(resolve => setImmediate(resolve))
  };
}

test('cadastro normaliza dados e persiste somente verificador PBKDF2 real com salt aleatório', async () => {
  const a = ambiente();
  const pessoa = await a.auth.cadastrar(dados);
  const registro = JSON.parse(a.disco.get(CHAVE)).cidadaos[0];
  assert.equal(registro.nome, 'João da Silva');
  assert.equal(registro.email, 'joao@exemplo.com');
  assert.match(registro.id, /^[a-f0-9]{32}$/);
  assert.match(registro.salt, /^[a-f0-9]{32}$/);
  assert.equal(registro.iteracoes, 600000);
  assert.equal(registro.hash, 'SHA-256');
  const esperado = pbkdf2Sync(
    dados.senha,
    Buffer.from(registro.salt, 'hex'),
    600000,
    32,
    'sha256'
  ).toString('hex');
  assert.equal(registro.credencialDerivada, esperado);
  assert.ok(Number.isFinite(Date.parse(registro.dataCriacao)));
  assert.ok(!a.disco.get(CHAVE).includes(dados.senha));
  assert.equal(a.sessao.size, 0);
  assert.deepEqual(Object.keys(pessoa).sort(), ['id', 'nome']);
  const b = await a.auth.cadastrar({ ...dados, email: 'segunda@exemplo.com' });
  const segundo = a.repo.buscarPorId(b.id);
  assert.notEqual(registro.id, segundo.id);
  assert.notEqual(registro.salt, segundo.salt);
  assert.notEqual(registro.credencialDerivada, segundo.credencialDerivada);
});

test('valida campos vazios, espaços, e-mail, senha curta e confirmação sem gravar', async () => {
  const a = ambiente();
  for (const [mudancas, campo] of [
    [{ nome: '   ' }, 'nome'],
    [{ nome: 'a'.repeat(121) }, 'nome'],
    [{ email: '' }, 'email'],
    [{ email: 'email errado@exemplo.com' }, 'email'],
    [{ email: 'nome@' }, 'email'],
    [{ senha: '' }, 'senha'],
    [{ senha: '1234567', confirmacao: '1234567' }, 'senha'],
    [{ senha: ' '.repeat(8) }, 'senha'],
    [{ senha: 'a'.repeat(1025) }, 'senha'],
    [{ confirmacao: '' }, 'confirmacao'],
    [{ confirmacao: 'diferente' }, 'confirmacao']
  ]) {
    await assert.rejects(a.auth.cadastrar({ ...dados, ...mudancas }), erro =>
      Boolean(erro.campos[campo])
    );
  }
  assert.equal(a.disco.size, 0);
});

test('e-mail duplicado ignora caixa e espaços externos, preservando a primeira conta', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  const antes = a.disco.get(CHAVE);
  await assert.rejects(a.auth.cadastrar({ ...dados, email: ' joao@EXEMPLO.COM ' }), erro =>
    Boolean(erro.campos.email)
  );
  assert.equal(a.disco.get(CHAVE), antes);
});

test('duas abas não duplicam e-mail nem perdem contas concorrentes com Web Locks', async () => {
  let fila = Promise.resolve();
  const locks = {
    request(chave, fn) {
      assert.equal(chave, CHAVE);
      const proxima = fila.then(fn);
      fila = proxima.catch(() => {});
      return proxima;
    }
  };
  const disco = new Map(),
    a = ambiente({ disco, locks }),
    b = ambiente({ disco, locks });
  const resultados = await Promise.allSettled([a.auth.cadastrar(dados), b.auth.cadastrar(dados)]);
  assert.equal(resultados.filter(r => r.status === 'fulfilled').length, 1);
  await Promise.all([
    a.auth.cadastrar({ ...dados, email: 'a@exemplo.com' }),
    b.auth.cadastrar({ ...dados, email: 'b@exemplo.com' })
  ]);
  assert.equal(JSON.parse(disco.get(CHAVE)).cidadaos.length, 3);
});

test('login normaliza e-mail, recarga restaura identificação, logout preserva contas e ocorrências', async () => {
  const a = ambiente();
  const cidadao = await a.auth.cadastrar(dados);
  await a.ocorrencias.inicializar();
  const ocorrencias = a.disco.get('sgo:ocorrencias:v1');
  a.sessao.set('sgo:adminLogado', 'true');
  await a.auth.entrar({ email: ' JOAO@EXEMPLO.COM ', senha: dados.senha });
  assert.deepEqual(JSON.parse(a.sessao.get(SESSAO)), { cidadaoId: cidadao.id });
  const b = ambiente({ disco: a.disco, sessao: a.sessao });
  assert.equal(b.auth.obterSessao().nome, 'João da Silva');
  const contas = a.disco.get(CHAVE);
  b.auth.sair();
  assert.equal(b.auth.obterSessao(), null);
  assert.equal(a.sessao.get('sgo:adminLogado'), 'true');
  assert.equal(a.disco.get(CHAVE), contas);
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), ocorrencias);
});

test('falhas de e-mail inexistente ou senha errada têm a mesma mensagem e não abrem sessão', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  const mensagens = [];
  for (const credenciais of [
    { email: dados.email, senha: 'incorreta' },
    { email: 'ausente@exemplo.com', senha: dados.senha }
  ]) {
    try {
      await a.auth.entrar(credenciais);
      assert.fail('Deveria rejeitar');
    } catch (erro) {
      mensagens.push(erro.message);
    }
  }
  assert.equal(mensagens[0], mensagens[1]);
  assert.match(mensagens[0], /E-mail ou senha inválidos/);
  assert.equal(a.sessao.size, 0);
});

test('duas contas alternam corretamente a identificação sem compartilhar sessões entre abas novas', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.cadastrar({ ...dados, nome: 'Maria Souza', email: 'maria@exemplo.com' });
  await a.auth.entrar(dados);
  assert.equal(a.auth.obterSessao().nome, 'João da Silva');
  a.auth.sair();
  await a.auth.entrar({ email: 'maria@exemplo.com', senha: dados.senha });
  assert.equal(a.auth.obterSessao().nome, 'Maria Souza');
  assert.equal(ambiente({ disco: a.disco }).auth.obterSessao(), null);
});

test('API indisponível ou derivação que falha nunca grava senhas como alternativa', async () => {
  for (const crypto of [
    null,
    { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) },
    {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: {
        importKey: async () => {
          throw Error('falha');
        },
        deriveBits() {}
      }
    }
  ]) {
    const a = ambiente({ crypto });
    await assert.rejects(a.auth.cadastrar(dados), /Web Crypto/);
    assert.equal(a.disco.size, 0);
  }
});

test('bloqueios de leitura, quota e sessionStorage têm erro claro sem falso sucesso', async () => {
  const a = ambiente({ falhas: { localWrite: true } });
  await assert.rejects(a.auth.cadastrar(dados), /Não foi possível salvar/);
  assert.equal(a.disco.size, 0);
  a.falhas.localWrite = false;
  await a.auth.cadastrar(dados);
  const antes = a.disco.get(CHAVE);
  a.falhas.localRead = true;
  await assert.rejects(a.auth.entrar(dados), /bloqueou/);
  a.falhas.localRead = false;
  a.falhas.sessionWrite = true;
  await assert.rejects(a.auth.entrar(dados), /sessionStorage/);
  assert.equal(a.sessao.size, 0);
  a.falhas.sessionWrite = false;
  await a.auth.entrar(dados);
  a.falhas.sessionRead = true;
  assert.throws(() => a.auth.obterSessao(), /sessionStorage/);
  a.falhas.sessionRead = false;
  a.falhas.sessionRemove = true;
  assert.throws(() => a.auth.sair(), /encerrar/);
  assert.ok(a.sessao.has(SESSAO));
  assert.equal(a.disco.get(CHAVE), antes);
});

test('base corrompida, parâmetros alterados e identificadores duplicados são preservados', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  const original = JSON.parse(a.disco.get(CHAVE));
  for (const texto of [
    '{',
    '{"versao":2,"cidadaos":[]}',
    JSON.stringify({ ...original, cidadaos: [original.cidadaos[0], original.cidadaos[0]] }),
    JSON.stringify({ ...original, cidadaos: [{ ...original.cidadaos[0], iteracoes: 999999999 }] }),
    JSON.stringify({ ...original, cidadaos: [{ ...original.cidadaos[0], salt: 'invalido' }] })
  ]) {
    a.disco.set(CHAVE, texto);
    assert.throws(() => a.repo.buscarPorEmail(dados.email));
    assert.equal(a.disco.get(CHAVE), texto);
  }
});

test('sessão malformada ou conta removida retorna visitante sem interferir na administração', () => {
  for (const texto of [
    '{',
    'null',
    '{"admin":true}',
    JSON.stringify({ cidadaoId: 'a'.repeat(32) })
  ]) {
    const a = ambiente({
      sessao: new Map([
        [SESSAO, texto],
        ['sgo:adminLogado', 'true']
      ])
    });
    assert.equal(a.auth.obterSessao(), null);
    assert.equal(a.sessao.has(SESSAO), false);
    assert.equal(a.sessao.get('sgo:adminLogado'), 'true');
  }
});

test('logout durante derivação cancela o login pendente', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  const pendente = a.auth.entrar(dados);
  a.auth.sair();
  await assert.rejects(pendente, /cancelada/);
  assert.equal(a.sessao.size, 0);
});

test('formulário real: erros específicos, foco, envio duplo, sucesso sem login automático', async () => {
  const a = ambiente({ pagina: 'cadastro.html' });
  await a.pronto();
  await a.enviar();
  assert.equal(a.elementos['conta-nome'].attributes['aria-invalid'], 'true');
  assert.ok(a.elementos['conta-nome'].focado);
  a.preencher();
  await Promise.all([a.enviar(), a.enviar()]);
  assert.equal(a.elementos['conta-sucesso'].hidden, false);
  assert.equal(a.elementos['conta-form'].hidden, true);
  assert.equal(a.elementos['conta-senha'].value, '');
  assert.equal(a.sessao.size, 0);
  assert.equal(JSON.parse(a.disco.get(CHAVE)).cidadaos.length, 1);
});

test('login e cabeçalho reais: visitante, identificação em recarga, segunda conta, logout e menu', async () => {
  const a = ambiente({ pagina: 'login.html' });
  await a.pronto();
  assert.equal(a.elementos['cidadao-acesso'].href, './login.html');
  assert.equal(a.elementos['cidadao-sair'].hidden, true);
  await a.auth.cadastrar(dados);
  await a.auth.cadastrar({ ...dados, nome: 'Maria Souza', email: 'maria@exemplo.com' });
  a.preencher({ email: dados.email, senha: 'errada' });
  await a.enviar();
  assert.match(a.elementos['conta-mensagem'].textContent, /E-mail ou senha inválidos/);
  assert.equal(a.redirecionamentos.length, 0);
  a.preencher();
  await a.enviar();
  assert.equal(a.redirecionamentos.at(-1), './index.html');
  const b = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await b.pronto();
  assert.equal(b.elementos['cidadao-identificacao'].textContent, 'Olá, João');
  assert.equal(b.elementos['cidadao-acesso'].hidden, true);
  await b.menu.emitir('click');
  assert.equal(b.menu.attributes['aria-expanded'], 'true');
  await b.header.emitir('keydown', { key: 'Escape' });
  assert.equal(b.menu.attributes['aria-expanded'], 'false');
  await b.elementos['cidadao-sair'].emitir('click');
  assert.equal(b.elementos['cidadao-acesso'].hidden, false);
  assert.ok(b.elementos['cidadao-acesso'].focado);
  const c = ambiente({ pagina: 'login.html', disco: a.disco, sessao: a.sessao });
  await c.pronto();
  c.preencher({ email: 'maria@exemplo.com', senha: dados.senha });
  await c.enviar();
  assert.equal(c.elementos['cidadao-identificacao'].textContent, 'Olá, Maria');
});

test('UI apresenta indisponibilidade de Web Crypto e falha ao salvar sem esconder formulário', async () => {
  const a = ambiente({ pagina: 'cadastro.html', crypto: null });
  await a.pronto();
  assert.equal(a.elementos['conta-enviar'].disabled, true);
  assert.match(a.elementos['conta-mensagem'].textContent, /Web Crypto/);
  const b = ambiente({ pagina: 'cadastro.html' });
  await b.pronto();
  b.falhas.localWrite = true;
  b.preencher();
  await b.enviar();
  assert.equal(b.elementos['conta-form'].hidden, false);
  assert.equal(b.elementos['conta-sucesso'].hidden, true);
  assert.match(b.elementos['conta-mensagem'].textContent, /salvar/);
  assert.equal(b.disco.has(CHAVE), false);
});

test('identificação trata nome como texto e reflete remoção da conta via evento de armazenamento', async () => {
  const a = ambiente({ pagina: 'login.html' });
  await a.pronto();
  await a.auth.cadastrar({ ...dados, nome: '<img/onerror=teste> Silva' });
  a.preencher();
  await a.enviar();
  assert.equal(a.elementos['cidadao-identificacao'].textContent, 'Olá, <img/onerror=teste>');
  a.disco.set(CHAVE, JSON.stringify({ versao: 1, cidadaos: [] }));
  await a.eventos.emitir('storage', { key: CHAVE });
  assert.equal(a.elementos['cidadao-acesso'].hidden, false);
  assert.equal(a.sessao.has(SESSAO), false);
});

test('cadastro de contas não modifica nem atribui proprietários às ocorrências existentes', async () => {
  const a = ambiente();
  await a.ocorrencias.inicializar();
  const antes = a.disco.get('sgo:ocorrencias:v1');
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  a.auth.sair();
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), antes);
  assert.equal((await a.ocorrencias.listar()).length, 8);
});

test('login valida preenchimento e preserva espaços da senha sem normalizá-la', async () => {
  const a = ambiente();
  await assert.rejects(a.auth.entrar({ email: '', senha: '' }), erro =>
    Boolean(erro.campos.email && erro.campos.senha)
  );
  const senha = '  senha de teste  ';
  await a.auth.cadastrar({ ...dados, senha, confirmacao: senha });
  await assert.rejects(
    a.auth.entrar({ email: dados.email, senha: senha.trim() }),
    /E-mail ou senha inválidos/
  );
  await a.auth.entrar({ email: dados.email, senha });
  assert.equal(a.auth.obterSessao().nome, 'João da Silva');
});

const ocorrenciaPessoal = {
  tipo: 'Buraco na via',
  gravidade: 'Alta',
  descricao: 'Registro de teste pessoal.',
  latitude: -28.67,
  longitude: -49.36
};
const linhasPainel = a => a.elementos['painel-lista'].children;
const protocolosPainel = a => linhasPainel(a).map(item => item.children[0].children[0].textContent);

test('Etapa 1.5: proprietário vem da sessão atual; visitantes e registros legados ficam sem vínculo', async () => {
  const a = ambiente();
  const antigos = JSON.stringify(await a.ocorrencias.inicializar());
  const joao = await a.auth.cadastrar(dados);
  const maria = await a.auth.cadastrar({
    ...dados,
    nome: 'Maria Souza',
    email: 'maria@exemplo.com'
  });
  await a.auth.entrar(dados);
  const primeiro = await a.ocorrencias.criar({ ...ocorrenciaPessoal, usuarioId: maria.id });
  assert.equal(primeiro.usuarioId, joao.id);
  a.auth.sair();
  const anonimo = await a.ocorrencias.criar({ ...ocorrenciaPessoal, usuarioId: joao.id });
  assert.equal(anonimo.usuarioId, null);
  await assert.rejects(a.ocorrencias.listarDoCidadao(), /Entre/);
  await a.auth.entrar({ email: 'maria@exemplo.com', senha: dados.senha });
  assert.equal((await a.ocorrencias.listarDoCidadao()).length, 0);
  const segundo = await a.ocorrencias.criar(ocorrenciaPessoal);
  assert.equal(segundo.usuarioId, maria.id);
  assert.deepEqual(
    Array.from(await a.ocorrencias.listarDoCidadao(), item => item.protocolo),
    [segundo.protocolo]
  );
  a.auth.sair();
  await a.auth.entrar(dados);
  assert.deepEqual(
    Array.from(await a.ocorrencias.listarDoCidadao(), item => item.protocolo),
    [primeiro.protocolo]
  );
  assert.equal(JSON.stringify((await a.ocorrencias.listar()).slice(0, 8)), antigos);
  assert.equal((await a.ocorrencias.buscarPorProtocolo(anonimo.protocolo)).usuarioId, null);
  const atualizado = await a.ocorrencias.atualizar(primeiro.id, {
    status: 'Resolvida',
    resposta: 'Concluído.',
    usuarioId: maria.id
  });
  assert.equal(atualizado.usuarioId, joao.id);
  assert.equal(atualizado.protocolo, primeiro.protocolo);
});

test('Etapa 1.5: vínculo usa a sessão no commit e não grava se a sessão não puder ser lida', async () => {
  let liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  let pausado = false;
  const a = ambiente({
    locks: {
      request(chave, fn) {
        return chave === 'sgo:ocorrencias:v1' && pausado ? espera.then(fn) : fn();
      }
    }
  });
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  await a.ocorrencias.inicializar();
  pausado = true;
  const pendente = a.ocorrencias.criar(ocorrenciaPessoal);
  a.auth.sair();
  liberar();
  assert.equal((await pendente).usuarioId, null);
  const antes = a.disco.get('sgo:ocorrencias:v1');
  a.falhas.sessionRead = true;
  await assert.rejects(a.ocorrencias.criar(ocorrenciaPessoal), /sessionStorage/);
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), antes);
});

test('Etapa 1.5: indicadores e filtros contam somente os registros da conta, incluindo canceladas no total', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const registros = [];
  for (const [indice, status] of [
    'Recebida',
    'Em análise',
    'Em andamento',
    'Resolvida',
    'Cancelada'
  ].entries()) {
    const registro = await a.ocorrencias.criar({
      ...ocorrenciaPessoal,
      tipo: indice % 2 ? 'Lixo' : 'Buraco na via'
    });
    registros.push(await a.ocorrencias.atualizar(registro.id, { status }));
  }
  // Datas determinísticas diferentes permitem conferir a ordenação sem modificar a aplicação.
  const base = JSON.parse(a.disco.get('sgo:ocorrencias:v1'));
  base.ocorrencias
    .filter(item => item.usuarioId)
    .forEach((item, indice) => {
      item.dataCriacao = `2026-11-0${indice + 1}T12:00:00.000Z`;
    });
  a.disco.set('sgo:ocorrencias:v1', JSON.stringify(base));
  const painel = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await painel.pronto();
  assert.equal(painel.elementos['painel-conteudo'].hidden, false);
  for (const [id, valor] of Object.entries({
    total: 5,
    aguardando: 2,
    andamento: 1,
    resolvidas: 1
  }))
    assert.equal(painel.elementos[`painel-${id}`].textContent, String(valor));
  assert.deepEqual(protocolosPainel(painel), registros.map(item => item.protocolo).reverse());
  assert.equal(linhasPainel(painel)[0].children[1].children.length, 4);
  assert.match(painel.elementos['painel-saudacao'].textContent, /Olá, João da Silva/);
  assert.equal(painel.elementos['cidadao-painel'].hidden, false);
  for (const [id, valor, quantidade] of [
    ['painel-status', 'Em análise', 1],
    ['painel-tipo', 'Buraco na via', 3],
    ['painel-protocolo', registros[0].protocolo.toLowerCase().replaceAll('-', ' - '), 1]
  ]) {
    await painel.elementos['painel-limpar'].emitir('click');
    painel.elementos[id].value = valor;
    await painel.elementos[id].emitir(id === 'painel-protocolo' ? 'input' : 'change');
    assert.equal(linhasPainel(painel).length, quantidade);
  }
  painel.elementos['painel-status'].value = 'Recebida';
  painel.elementos['painel-tipo'].value = 'Buraco na via';
  await painel.elementos['painel-filtros'].emitir('submit');
  assert.equal(linhasPainel(painel).length, 1);
  painel.elementos['painel-status'].value = 'Cancelada';
  await painel.elementos['painel-status'].emitir('change');
  assert.equal(linhasPainel(painel).length, 0);
  assert.equal(painel.elementos['painel-sem-resultados'].hidden, false);
  assert.equal(painel.elementos['painel-vazio'].hidden, true);
  assert.equal(painel.elementos['painel-total'].textContent, '5');
  await painel.elementos['painel-limpar'].emitir('click');
  assert.equal(linhasPainel(painel).length, 5);
});

test('Etapa 1.5: painel vazio não cria ocorrências pessoais e dados corrompidos não parecem lista vazia', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  await a.ocorrencias.inicializar();
  const antes = a.disco.get('sgo:ocorrencias:v1');
  const p = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.equal(p.elementos['painel-vazio'].hidden, false);
  assert.equal(p.elementos['painel-sem-resultados'].hidden, true);
  assert.equal(p.elementos['painel-total'].textContent, '0');
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), antes);
  a.disco.set('sgo:ocorrencias:v1', '{');
  await p.eventos.emitir('storage', { key: 'sgo:ocorrencias:v1' });
  assert.equal(p.elementos['painel-conteudo'].hidden, true);
  assert.equal(p.elementos['painel-vazio'].hidden, true);
  assert.equal(p.elementos['painel-total'].textContent, '—');
  assert.equal(p.elementos['painel-mensagem'].hidden, false);
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), '{');
});

test('Etapa 1.5: painel exige sessão cidadã e retorna do login somente ao destino permitido', async () => {
  const visitante = ambiente({
    pagina: 'minhas-ocorrencias.html',
    sessao: new Map([['sgo:adminLogado', 'true']])
  });
  await visitante.pronto();
  assert.equal(visitante.elementos['painel-conteudo'].hidden, true);
  assert.equal(visitante.redirecionamentos.at(-1), 'login.html?retorno=painel');
  const bloqueado = ambiente({ pagina: 'minhas-ocorrencias.html', falhas: { sessionRead: true } });
  await bloqueado.pronto();
  assert.equal(bloqueado.elementos['painel-conteudo'].hidden, true);
  assert.match(bloqueado.elementos['painel-mensagem'].textContent, /sessionStorage/);
  const a = ambiente({ pagina: 'login.html', busca: '?retorno=painel' });
  await a.pronto();
  await a.auth.cadastrar(dados);
  assert.equal(a.elementos['conta-orientacao'].hidden, false);
  a.preencher();
  await a.enviar();
  assert.equal(a.redirecionamentos.at(-1), './minhas-ocorrencias.html');
  const outro = ambiente({
    pagina: 'login.html',
    disco: a.disco,
    busca: '?retorno=https://exemplo.com'
  });
  await outro.pronto();
  outro.preencher();
  await outro.enviar();
  assert.equal(outro.redirecionamentos.at(-1), './index.html');
});

test('Etapa 1.5: atualização administrativa aparece no painel e no link de detalhes da consulta existente', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const registro = await a.ocorrencias.criar(ocorrenciaPessoal);
  const p = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  const atualizado = await a.ocorrencias.atualizar(registro.id, {
    status: 'Em andamento',
    resposta: 'Equipe acionada para vistoria.'
  });
  await p.eventos.emitir('storage', { key: 'sgo:ocorrencias:v1' });
  assert.equal(p.elementos['painel-andamento'].textContent, '1');
  assert.equal(linhasPainel(p)[0].children[0].children[1].textContent, 'Em andamento');
  const link = linhasPainel(p)[0].children[2].href;
  assert.equal(link, `consultar.html?protocolo=${registro.protocolo}`);
  const consulta = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    sessao: a.sessao,
    busca: link.slice(link.indexOf('?'))
  });
  await consulta.pronto();
  assert.equal(consulta.elementos['consulta-resultado'].hidden, false);
  assert.equal(consulta.elementos['resultado-protocolo'].textContent, registro.protocolo);
  assert.equal(consulta.elementos['resultado-descricao'].textContent, registro.descricao);
  assert.equal(consulta.elementos['resultado-status'].textContent, 'Em andamento');
  assert.equal(consulta.elementos['resultado-resposta'].textContent, atualizado.resposta);
  assert.equal(
    consulta.elementos['resultado-dataAtualizacao'].attributes.datetime,
    atualizado.dataAtualizacao
  );
  assert.equal(consulta.elementos['resultado-latitude'].textContent, String(registro.latitude));
});

test('Etapa 1.5: logout limpa o painel imediatamente; histórico e troca de conta não reapresentam dados anteriores', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const joao = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.auth.cadastrar({ ...dados, nome: 'Maria Souza', email: 'maria@exemplo.com' });
  a.sessao.set('sgo:adminLogado', 'true');
  const p = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.deepEqual(protocolosPainel(p), [joao.protocolo]);
  await p.elementos['cidadao-sair'].emitir('click');
  assert.equal(linhasPainel(p).length, 0);
  assert.equal(p.elementos['painel-conteudo'].hidden, true);
  assert.equal(p.redirecionamentos.at(-1), 'login.html?retorno=painel');
  assert.equal(a.sessao.get('sgo:adminLogado'), 'true');
  await a.auth.entrar({ email: 'maria@exemplo.com', senha: dados.senha });
  const maria = await a.ocorrencias.criar(ocorrenciaPessoal);
  await p.eventos.emitir('pageshow', { persisted: true });
  assert.deepEqual(protocolosPainel(p), [maria.protocolo]);
  assert.match(p.elementos['painel-saudacao'].textContent, /Maria Souza/);
  await p.eventos.emitir('pagehide');
  assert.equal(linhasPainel(p).length, 0);
  assert.equal(p.elementos['painel-conteudo'].hidden, true);
  await p.eventos.emitir('pageshow', { persisted: true });
  assert.deepEqual(protocolosPainel(p), [maria.protocolo]);
  a.auth.sair();
  await a.auth.entrar(dados);
  await p.eventos.emitir('focus');
  assert.deepEqual(protocolosPainel(p), [joao.protocolo]);
});

test('Etapa 1.5: mudança de sessão durante leitura pendente não renderiza registros da conta anterior', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.auth.cadastrar({ ...dados, nome: 'Maria Souza', email: 'maria@exemplo.com' });
  let liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  const p = ambiente({
    pagina: 'minhas-ocorrencias.html',
    disco: a.disco,
    sessao: a.sessao,
    locks: {
      request(chave, fn) {
        return chave === 'sgo:ocorrencias:v1' ? espera.then(fn) : fn();
      }
    }
  });
  a.auth.sair();
  await a.auth.entrar({ email: 'maria@exemplo.com', senha: dados.senha });
  liberar();
  await p.pronto();
  assert.equal(linhasPainel(p).length, 0);
  assert.equal(p.elementos['painel-total'].textContent, '0');
  assert.match(p.elementos['painel-saudacao'].textContent, /Maria Souza/);
});

test('Etapa 1.5: saudação usa texto e propriedade inválida não é silenciosamente removida', async () => {
  const a = ambiente();
  await a.auth.cadastrar({ ...dados, nome: '<script>teste</script> Silva' });
  await a.auth.entrar(dados);
  const registro = await a.ocorrencias.criar(ocorrenciaPessoal);
  const p = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.match(p.elementos['painel-saudacao'].textContent, /<script>teste<\/script>/);
  const base = JSON.parse(a.disco.get('sgo:ocorrencias:v1'));
  base.ocorrencias.find(item => item.id === registro.id).usuarioId = 42;
  const corrompido = JSON.stringify(base);
  a.disco.set('sgo:ocorrencias:v1', corrompido);
  assert.equal((await a.ocorrencias.listar()).length, 8);
  await assert.rejects(a.ocorrencias.criar(ocorrenciaPessoal), /inválidos/);
  assert.equal(a.disco.get('sgo:ocorrencias:v1'), corrompido);
});

test('revisão: retorno de foco mantém painel, filtros e nós; atualização altera somente o cartão afetado', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const primeiro = await a.ocorrencias.criar(ocorrenciaPessoal);
  const segundo = await a.ocorrencias.criar(ocorrenciaPessoal);
  let suspender = false;
  let liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  const p = ambiente({
    pagina: 'minhas-ocorrencias.html',
    disco: a.disco,
    sessao: a.sessao,
    locks: {
      request(chave, fn) {
        return suspender ? espera.then(fn) : fn();
      }
    }
  });
  await p.pronto();
  const lista = p.elementos['painel-lista'];
  const anteriores = new Map(
    lista.children.map(el => [el.children[0].children[0].textContent, el])
  );
  p.elementos['painel-protocolo'].value = ' oc- ';
  p.elementos['painel-tipo'].value = ocorrenciaPessoal.tipo;
  await p.elementos['painel-tipo'].emitir('change');
  suspender = true;
  const foco = p.eventos.emitir('focus');
  assert.equal(p.elementos['painel-conteudo'].hidden, false);
  assert.equal(p.elementos['painel-filtros-campos'].disabled, false);
  assert.equal(p.elementos['painel-mensagem'].hidden, true);
  assert.equal(lista.children.length, 2);
  liberar();
  await foco;
  for (const el of lista.children)
    assert.equal(el, anteriores.get(el.children[0].children[0].textContent));
  assert.equal(p.elementos['painel-protocolo'].value, ' oc- ');
  assert.equal(p.elementos['painel-tipo'].value, ocorrenciaPessoal.tipo);
  await a.ocorrencias.atualizar(primeiro.id, {
    status: 'Em andamento',
    resposta: 'Vistoria agendada.'
  });
  await p.eventos.emitir('focus');
  assert.equal(p.elementos['painel-andamento'].textContent, '1');
  assert.equal(
    lista.children.find(el => el.children[0].children[0].textContent === segundo.protocolo),
    anteriores.get(segundo.protocolo)
  );
  assert.notEqual(
    lista.children.find(el => el.children[0].children[0].textContent === primeiro.protocolo),
    anteriores.get(primeiro.protocolo)
  );
  p.elementos['painel-status'].value = 'Em andamento';
  await p.elementos['painel-status'].emitir('change');
  await p.eventos.emitir('focus');
  assert.deepEqual(
    linhasPainel(p).map(el => el.children[0].children[0].textContent),
    [primeiro.protocolo]
  );
  assert.equal(p.elementos['painel-status'].value, 'Em andamento');
});

test('revisão: falha de leitura após foco informa erro; logout durante atualização limpa os dados', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  await a.ocorrencias.criar(ocorrenciaPessoal);
  let suspender = false;
  let liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  const p = ambiente({
    pagina: 'minhas-ocorrencias.html',
    disco: a.disco,
    sessao: a.sessao,
    locks: {
      request(chave, fn) {
        return suspender ? espera.then(fn) : fn();
      }
    }
  });
  await p.pronto();
  const original = a.disco.get('sgo:ocorrencias:v1');
  a.disco.set('sgo:ocorrencias:v1', '{inválido');
  await p.eventos.emitir('focus');
  assert.equal(p.elementos['painel-conteudo'].hidden, true);
  assert.match(p.elementos['painel-mensagem'].textContent, /preservados/);
  a.disco.set('sgo:ocorrencias:v1', original);
  await p.eventos.emitir('focus');
  assert.equal(p.elementos['painel-total'].textContent, '1');
  suspender = true;
  const foco = p.eventos.emitir('focus');
  p.auth.sair();
  assert.equal(p.elementos['painel-conteudo'].hidden, true);
  assert.equal(p.elementos['painel-lista'].children.length, 0);
  liberar();
  await foco;
  assert.equal(p.elementos['painel-lista'].children.length, 0);
});

test('Etapa 1.7: notificações por sessão, leitura persistente e contas independentes', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Em andamento', resposta: 'Equipe acionada.' });
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  let avisos = await p.acompanhamento.listar();
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].lida, false);
  const host = p.elementos['cidadao-notificacoes'];
  assert.equal(host.hidden, false);
  assert.equal(host.children[0].children[0].textContent, '1');
  await host.children[0].emitir('click');
  assert.equal(host.children[1].hidden, false);
  await host.children[1].children[4].children[0].children[5].emitir('click');
  await p.pronto();
  assert.equal((await p.acompanhamento.listar())[0].lida, true);
  assert.equal(host.children[0].children[0].textContent, '0');
  await host.children[1].emitir('keydown', { key: 'Escape' });
  assert.equal(host.children[1].hidden, true);
  assert.equal(host.children[0].focado, true);
  await p.auth.sair();
  assert.equal(host.hidden, true);
  await a.auth.cadastrar({ ...dados, nome: 'Outra Pessoa', email: 'outra@exemplo.com' });
  await a.auth.entrar({ email: 'outra@exemplo.com', senha: dados.senha });
  await p.pronto();
  assert.equal((await p.acompanhamento.listar()).length, 0);
  await assert.rejects(p.acompanhamento.marcar([avisos[0].id]), /não encontrada/);
  await a.auth.entrar(dados);
  const recarga = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await recarga.pronto();
  assert.equal((await recarga.acompanhamento.listar())[0].lida, true);
});

test('Etapa 1.7: retorno de foco preserva nós e todas como lidas marca só eventos existentes', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Em análise' });
  await a.ocorrencias.atualizar(item.id, { resposta: 'Em avaliação.' });
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  const painel = p.elementos['cidadao-notificacoes'].children[1];
  const lista = painel.children[4];
  const linha = lista.children[0];
  await p.eventos.emitir('focus');
  assert.equal(lista.children[0], linha);
  await painel.children[3].emitir('click');
  await p.pronto();
  assert.ok((await p.acompanhamento.listar()).every(item => item.lida));
  await a.ocorrencias.atualizar(item.id, { status: 'Resolvida' });
  await p.eventos.emitir('storage', { key: 'sgo:ocorrencias:v1' });
  assert.equal((await p.acompanhamento.listar()).filter(i => !i.lida).length, 1);
});

test('Etapa 1.7: leitura inválida ou falha de gravação não apaga estado anterior', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Em análise' });
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  const avisos = await p.acompanhamento.listar();
  p.falhas.localWrite = true;
  await assert.rejects(p.acompanhamento.marcar([avisos[0].id]), /Não foi possível/);
  assert.equal((await p.acompanhamento.listar())[0].lida, false);
  p.falhas.localWrite = false;
  const chave = 'sgo:notificacoes-lidas:v1:' + p.auth.obterSessao().id;
  a.disco.set(chave, '{invalido');
  await assert.rejects(p.acompanhamento.listar(), /preservados/);
  await assert.rejects(p.acompanhamento.marcar([avisos[0].id]), /preservados/);
  assert.equal(a.disco.get(chave), '{invalido');
});

test('Etapa 1.7: consulta reutiliza linha do tempo e não expõe identificadores internos', async () => {
  const a = ambiente();
  const item = (await a.ocorrencias.listar())[0];
  const c = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    busca: '?protocolo=' + item.protocolo
  });
  await c.pronto();
  assert.match(c.elementos['resultado-historico'].children[1].textContent, /Não há alterações/);
  const atualizado = await a.ocorrencias.atualizar(item.id, {
    status: 'Resolvida',
    resposta: '<script>texto</script>'
  });
  await c.eventos.emitir('storage', { key: 'sgo:ocorrencias:v1' });
  const secao = c.elementos['resultado-historico'];
  assert.equal(secao.children[1].children.length, 1);
  const evento = secao.children[1].children[0];
  assert.match(evento.children[0].textContent, /Recebida → Resolvida/);
  assert.ok(!evento.children[0].textContent.includes(atualizado.historico[0].id));
  assert.ok(!evento.children[0].textContent.includes('<script>'));
  assert.equal(evento.children[1].attributes.datetime, atualizado.dataAtualizacao);
});

test('Etapa 1.7: visitante e eventos anteriores à criação da conta não geram notificações', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const proprio = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(proprio.id, { status: 'Resolvida' });
  a.auth.sair();
  const visitante = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(visitante.id, { status: 'Resolvida' });
  await a.auth.entrar(dados);
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.equal((await p.acompanhamento.listar()).length, 1);
  const base = JSON.parse(a.disco.get(CHAVE));
  base.cidadaos[0].dataCriacao = new Date(Date.now() + 3600000).toISOString();
  a.disco.set(CHAVE, JSON.stringify(base));
  assert.equal((await p.acompanhamento.listar()).length, 0);
});

test('Etapa 1.7: logout durante leitura pendente descarta notificações da conta anterior', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Resolvida' });
  let liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  const p = ambiente({
    pagina: 'index.html',
    disco: a.disco,
    sessao: a.sessao,
    locks: { request: (chave, fn) => espera.then(fn) }
  });
  p.auth.sair();
  liberar();
  await p.pronto();
  await p.pronto();
  const host = p.elementos['cidadao-notificacoes'];
  assert.equal(host.hidden, true);
  assert.equal(host.children[1].children[4].children.length, 0);
});

test('Auditoria 2.0: contador acessível deixa de anunciar valor antigo quando a leitura falha', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Resolvida' });
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  const sino = p.elementos['cidadao-notificacoes'].children[0];
  assert.match(sino.attributes['aria-label'], /1 não lidas/);
  p.falhas.localRead = true;
  await p.eventos.emitir('focus');
  assert.match(sino.attributes['aria-label'], /indisponíveis/);
});

test('Auditoria 2.0: ordenação pessoal usa instantes reais para datas com fusos diferentes', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const um = await a.ocorrencias.criar(ocorrenciaPessoal);
  const dois = await a.ocorrencias.criar(ocorrenciaPessoal);
  const base = JSON.parse(a.disco.get('sgo:ocorrencias:v1'));
  const primeiro = base.ocorrencias.find(i => i.id === um.id);
  const segundo = base.ocorrencias.find(i => i.id === dois.id);
  primeiro.dataCriacao = '2026-11-10T12:00:00-03:00';
  segundo.dataCriacao = '2026-11-10T14:00:00Z';
  primeiro.dataAtualizacao = segundo.dataAtualizacao = '2026-11-10T16:00:00Z';
  a.disco.set('sgo:ocorrencias:v1', JSON.stringify(base));
  const p = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.equal(
    p.elementos['painel-lista'].children[0].children[0].children[0].textContent,
    um.protocolo
  );
});

test('Auditoria 2.0: erro de marcação pendente não substitui a mensagem da nova conta', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.cadastrar({ ...dados, nome: 'Conta B', email: 'contab@exemplo.com' });
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Resolvida' });
  let pausar = false,
    liberar;
  const espera = new Promise(resolve => {
    liberar = resolve;
  });
  const p = ambiente({
    pagina: 'index.html',
    disco: a.disco,
    sessao: a.sessao,
    locks: {
      request: (chave, fn) =>
        pausar && chave.startsWith('sgo:notificacoes-lidas:') ? espera.then(fn) : fn()
    }
  });
  await p.pronto();
  const central = p.elementos['cidadao-notificacoes'].children[1];
  pausar = true;
  const marcacao = central.children[4].children[0].children[5].emitir('click');
  p.auth.sair();
  await p.auth.entrar({ email: 'contab@exemplo.com', senha: dados.senha });
  await p.pronto();
  assert.equal(central.children[2].textContent, 'Você ainda não tem notificações.');
  liberar();
  await marcacao;
  await p.pronto();
  assert.equal(central.children[2].textContent, 'Você ainda não tem notificações.');
  assert.equal((await p.acompanhamento.listar()).length, 0);
});

test('Auditoria 2.0: notificações ordenam instantes reais mesmo com fusos distintos', async () => {
  const a = ambiente();
  await a.auth.cadastrar(dados);
  await a.auth.entrar(dados);
  const item = await a.ocorrencias.criar(ocorrenciaPessoal);
  await a.ocorrencias.atualizar(item.id, { status: 'Em análise' });
  await a.ocorrencias.atualizar(item.id, { status: 'Resolvida' });
  const base = JSON.parse(a.disco.get('sgo:ocorrencias:v1'));
  const registro = base.ocorrencias.find(i => i.id === item.id);
  registro.dataCriacao = '2027-01-01T00:00:00Z';
  registro.dataAtualizacao = '2027-01-02T16:00:00Z';
  registro.historico[0].data = '2027-01-02T14:00:00Z';
  registro.historico[1].data = '2027-01-02T12:00:00-03:00';
  registro.historico.forEach(e => {
    e.id = registro.id + ':' + e.data;
  });
  a.disco.set('sgo:ocorrencias:v1', JSON.stringify(base));
  const p = ambiente({ pagina: 'index.html', disco: a.disco, sessao: a.sessao });
  await p.pronto();
  assert.equal((await p.acompanhamento.listar())[0].alteracoes.statusNovo, 'Resolvida');
});
