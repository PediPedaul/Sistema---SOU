// Node é usado somente para testes. A aplicação não possui backend nem dependências npm.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const fonte = fs.readFileSync(path.join(__dirname, '../js/storage.js'), 'utf8');

function ambiente(disco = new Map(), falha = '', opcoes = {}) {
  const localStorage = {
    getItem(chave) {
      if (falha === 'leitura') throw new Error('SecurityError');
      return disco.has(chave) ? disco.get(chave) : null;
    },
    setItem(chave, valor) {
      if (falha === 'escrita') throw new Error('QuotaExceededError');
      disco.set(chave, valor);
    }
  };
  const contexto = {
    Date: opcoes.Date || Date,
    window: {
      localStorage,
      navigator: { locks: opcoes.locks },
      sessionStorage: { getItem: () => (opcoes.admin ? 'true' : null) }
    }
  };
  vm.runInNewContext(fonte, contexto);
  return { ...contexto.window.SGO, disco };
}

const dados = {
  tipo: 'Buraco na via',
  gravidade: 'Alta',
  descricao: 'Buraco próximo à praça.',
  latitude: -28.67,
  longitude: -49.36
};

test('inicializa oito exemplos completos com todos os status e tipos', async () => {
  const a = ambiente();
  const itens = await a.repositorio.inicializar();
  assert.equal(itens.length, 8);
  assert.equal(new Set(itens.map(item => item.protocolo)).size, 8);
  assert.equal(new Set(itens.map(item => item.tipo)).size, 7);
  assert.equal(new Set(itens.map(item => item.status)).size, 5);
  assert.equal(itens.filter(item => item.status === 'Em andamento').length, 2);
  assert.equal(itens.filter(item => item.status === 'Resolvida').length, 2);
  assert.equal(JSON.parse(a.disco.get(a.CHAVE)).versao, 1);
});

test('reabrir o sistema não recria nem altera a demonstração', async () => {
  const a = ambiente();
  await a.repositorio.inicializar();
  const antes = a.disco.get(a.CHAVE);
  const b = ambiente(a.disco);
  await b.repositorio.inicializar();
  await b.repositorio.inicializar();
  assert.equal(a.disco.get(a.CHAVE), antes);
});

test('uma base vazia existente permanece vazia', async () => {
  const a = ambiente();
  a.disco.set(a.CHAVE, JSON.stringify({ versao: 1, ocorrencias: [] }));
  assert.equal((await a.repositorio.inicializar()).length, 0);
});

test('cria protocolos distintos e recupera registros após recarregar', async () => {
  const a = ambiente();
  const criados = await Promise.all(Array.from({ length: 15 }, () => a.repositorio.criar(dados)));
  assert.equal(new Set(criados.map(item => item.protocolo)).size, 15);
  assert.match(criados[0].protocolo, /^OC-\d{4}-0009$/);
  const b = ambiente(a.disco);
  assert.equal((await b.repositorio.listar()).length, 23);
  const salvo = await b.repositorio.buscarPorProtocolo(`  ${criados[0].protocolo.toLowerCase()}  `);
  assert.equal(salvo.descricao, dados.descricao);
  assert.equal(salvo.latitude, dados.latitude);
  assert.equal(salvo.status, 'Recebida');
  assert.equal(await b.repositorio.buscarPorProtocolo('OC-0000-9999'), null);
});

test('status e resposta persistem sem permitir mudança de protocolo', async () => {
  const a = ambiente();
  const criado = await a.repositorio.criar(dados);
  await a.repositorio.atualizar(criado.id, {
    status: 'Resolvida',
    resposta: 'Reparo concluído.',
    protocolo: 'alterado'
  });
  const salvo = await ambiente(a.disco).repositorio.buscarPorId(criado.id);
  assert.equal(salvo.status, 'Resolvida');
  assert.equal(salvo.resposta, 'Reparo concluído.');
  assert.equal(salvo.protocolo, criado.protocolo);
  assert.equal(salvo.dataCriacao, criado.dataCriacao);
  assert.ok(Date.parse(salvo.dataAtualizacao) >= Date.parse(salvo.dataCriacao));
});

test('rejeita dados inválidos sem modificar registros salvos', async () => {
  const a = ambiente();
  const itens = await a.repositorio.inicializar();
  const antes = a.disco.get(a.CHAVE);
  for (const alteracao of [
    { latitude: 91 },
    { longitude: -181 },
    { latitude: '' },
    { tipo: 'Inválido' },
    { gravidade: 'Inválida' },
    { descricao: '   ' }
  ]) {
    await assert.rejects(a.repositorio.criar({ ...dados, ...alteracao }), /inválidos/);
  }
  await assert.rejects(
    a.repositorio.atualizar(itens[0].id, { status: 'Inexistente' }),
    /inválidos/
  );
  await assert.rejects(
    a.repositorio.atualizar('ausente', { status: 'Resolvida' }),
    /não encontrada/
  );
  assert.equal(a.disco.get(a.CHAVE), antes);
});

test('dados retornados não alteram o armazenamento por referência', async () => {
  const a = ambiente();
  const itens = await a.repositorio.listar();
  itens[0].descricao = 'Modificação externa';
  assert.notEqual((await a.repositorio.listar())[0].descricao, 'Modificação externa');
});

test('JSON corrompido ou versão incompatível não são sobrescritos', async () => {
  const a = ambiente();
  for (const texto of [
    '{corrompido',
    '{"versao":2,"ocorrencias":[]}',
    '{"versao":1,"ocorrencias":[{}]}'
  ]) {
    a.disco.set(a.CHAVE, texto);
    await assert.rejects(a.repositorio.inicializar());
    assert.equal(a.disco.get(a.CHAVE), texto);
  }
});

test('registros duplicados são identificados sem apagar os dados', async () => {
  const a = ambiente();
  const itens = await a.repositorio.inicializar();
  const texto = JSON.stringify({ versao: 1, ocorrencias: [itens[0], itens[0]] });
  a.disco.set(a.CHAVE, texto);
  await assert.rejects(a.repositorio.listar(), /repetidos/);
  assert.equal(a.disco.get(a.CHAVE), texto);
});

test('armazenamento bloqueado e cota excedida retornam erro explícito', async () => {
  await assert.rejects(ambiente(new Map(), 'leitura').repositorio.inicializar(), /bloqueou/);
  const a = ambiente(new Map(), 'escrita');
  await assert.rejects(a.repositorio.inicializar(), /Não foi possível salvar/);
  assert.equal(a.disco.size, 0);
});

test('todas as páginas e recursos locais referenciados existem', () => {
  const raiz = path.join(__dirname, '..');
  const paginas = [
    'index.html',
    'nova-ocorrencia.html',
    'consultar.html',
    'mapa.html',
    'cadastro.html',
    'login.html',
    'minhas-ocorrencias.html',
    'admin/login.html',
    'admin/dashboard.html',
    'admin/ocorrencia.html'
  ];
  for (const pagina of paginas) {
    const arquivo = path.join(raiz, pagina);
    const html = fs.readFileSync(arquivo, 'utf8');
    assert.match(html, /lang="pt-BR"/);
    assert.match(html, /name="viewport"/);
    for (const [, destino] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^https?:/.test(destino)) continue;
      const [recurso, fragmento] = destino.split('#');
      const caminho = recurso.split('?')[0];
      const alvo = caminho ? path.resolve(path.dirname(arquivo), caminho) : arquivo;
      assert.ok(fs.existsSync(alvo), `${pagina}: ${destino}`);
      if (fragmento) {
        const ids = [...fs.readFileSync(alvo, 'utf8').matchAll(/\bid="([^"]+)"/g)].map(
          item => item[1]
        );
        assert.ok(
          ids.includes(decodeURIComponent(fragmento)),
          `${pagina}: âncora ausente em ${destino}`
        );
      }
    }
  }
});

test('base legada continua sequência máxima sem alterar os registros existentes', async () => {
  const a = ambiente();
  const itens = await a.repositorio.inicializar();
  const ano = new Date().getFullYear();
  itens[0].protocolo = `OC-${ano}-0099`;
  a.disco.set(a.CHAVE, JSON.stringify({ versao: 1, ocorrencias: itens }));
  const criado = await ambiente(a.disco).repositorio.criar(dados);
  assert.equal(criado.protocolo, `OC-${ano}-0100`);
  const base = JSON.parse(a.disco.get(a.CHAVE));
  assert.deepEqual(base.ocorrencias.slice(0, 8), JSON.parse(JSON.stringify(itens)));
  assert.equal(base.sequencias[ano], 100);
  assert.equal(a.disco.size, 1);
});

test('contador gravado não recua com registros fora de ordem ou retirada do maior registro', async () => {
  const a = ambiente();
  const primeiro = await a.repositorio.criar(dados);
  const segundo = await a.repositorio.criar(dados);
  const base = JSON.parse(a.disco.get(a.CHAVE));
  base.ocorrencias = base.ocorrencias.filter(item => item.id !== segundo.id).reverse();
  a.disco.set(a.CHAVE, JSON.stringify(base));
  const proximo = await ambiente(a.disco).repositorio.criar(dados);
  assert.equal(Number(proximo.protocolo.slice(8)), Number(segundo.protocolo.slice(8)) + 1);
  assert.notEqual(proximo.id, primeiro.id);
  const atualizado = JSON.parse(a.disco.get(a.CHAVE));
  atualizado.ocorrencias = [];
  a.disco.set(a.CHAVE, JSON.stringify(atualizado));
  const novo = await ambiente(a.disco).repositorio.criar(dados);
  assert.equal(Number(novo.protocolo.slice(8)), Number(proximo.protocolo.slice(8)) + 1);
  assert.equal((await a.repositorio.listar()).length, 1);
});

test('sequências são anuais e continuam após 9999 sem truncar o protocolo', async () => {
  const a = ambiente();
  const ano = new Date().getFullYear();
  a.disco.set(
    a.CHAVE,
    JSON.stringify({ versao: 1, ocorrencias: [], sequencias: { [ano]: 9999, [ano - 1]: 50000 } })
  );
  const criado = await a.repositorio.criar(dados);
  assert.equal(criado.protocolo, `OC-${ano}-10000`);
  assert.equal(JSON.parse(a.disco.get(a.CHAVE)).sequencias[ano - 1], 50000);
});

test('contador corrompido ou esgotado não causa repetição nem sobrescrita', async () => {
  const a = ambiente();
  const ano = new Date().getFullYear();
  for (const sequencias of [
    null,
    [],
    { [ano]: -1 },
    { [ano]: '9' },
    { [ano]: Number.MAX_SAFE_INTEGER }
  ]) {
    const antes = JSON.stringify({ versao: 1, ocorrencias: [], sequencias });
    a.disco.set(a.CHAVE, antes);
    await assert.rejects(a.repositorio.criar(dados));
    assert.equal(a.disco.get(a.CHAVE), antes);
  }
});

test('edição preserva criação e avança atualização mesmo no mesmo milissegundo', async () => {
  class RelogioFixo extends Date {
    constructor(...args) {
      super(...(args.length ? args : ['2026-11-10T12:00:00.000Z']));
    }
  }
  const a = ambiente(new Map(), '', { Date: RelogioFixo });
  const original = await a.repositorio.criar(dados);
  const primeira = await a.repositorio.atualizar(original.id, { status: 'Em andamento' }, original);
  const segunda = await a.repositorio.atualizar(original.id, { resposta: '' }, primeira);
  assert.ok(Date.parse(primeira.dataAtualizacao) > Date.parse(original.dataAtualizacao));
  assert.ok(Date.parse(segunda.dataAtualizacao) > Date.parse(primeira.dataAtualizacao));
  assert.equal(segunda.dataCriacao, original.dataCriacao);
  assert.equal((await a.repositorio.listar()).length, 9);
});

test('duas edições concorrentes com a mesma versão não sobrescrevem uma à outra', async () => {
  let fila = Promise.resolve();
  const locks = {
    request(chave, operacao) {
      const proxima = fila.then(operacao);
      fila = proxima.catch(() => {});
      return proxima;
    }
  };
  const disco = new Map();
  const a = ambiente(disco, '', { locks });
  const original = await a.repositorio.criar(dados);
  const b = ambiente(disco, '', { locks });
  const resultados = await Promise.allSettled([
    a.repositorio.atualizar(
      original.id,
      { status: 'Em andamento', resposta: 'Equipe A' },
      original
    ),
    b.repositorio.atualizar(original.id, { status: 'Resolvida', resposta: 'Equipe B' }, original)
  ]);
  assert.equal(resultados.filter(item => item.status === 'fulfilled').length, 1);
  const rejeitado = resultados.find(item => item.status === 'rejected');
  assert.match(rejeitado.reason.message, /mudou em outra página/);
  const salvo = await b.repositorio.buscarPorId(original.id);
  assert.equal(salvo.resposta, 'Equipe A');
  assert.equal(salvo.status, 'Em andamento');
});

test('páginas possuem IDs únicos, rótulos associados e scripts locais na ordem correta', () => {
  const paginas = [
    'index.html',
    'nova-ocorrencia.html',
    'consultar.html',
    'mapa.html',
    'cadastro.html',
    'login.html',
    'minhas-ocorrencias.html',
    'admin/login.html',
    'admin/dashboard.html',
    'admin/ocorrencia.html'
  ];
  for (const pagina of paginas) {
    const html = fs.readFileSync(path.join(__dirname, '..', pagina), 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(item => item[1]);
    assert.equal(ids.length, new Set(ids).size, `${pagina}: ID repetido`);
    const rotulos = [...html.matchAll(/\bfor="([^"]+)"/g)].map(item => item[1]);
    for (const tag of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
      if (/type="hidden"/.test(tag[0])) continue;
      const id = /\bid="([^"]+)"/.exec(tag[0])?.[1];
      assert.ok(id && rotulos.includes(id), `${pagina}: campo sem label`);
    }
    for (const atributo of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
      for (const id of atributo[1].split(' '))
        assert.ok(ids.includes(id), `${pagina}: referência ARIA ausente ${id}`);
    }
    const scripts = [...html.matchAll(/<script\b[^>]+src="([^"]+)"[^>]*>/g)].map(item => item[1]);
    assert.ok(
      scripts.findIndex(src => src.endsWith('/storage.js')) <
        scripts.findIndex(src => src.endsWith('/app.js'))
    );
    if (scripts.some(src => src.endsWith('/mapa.js')))
      assert.ok(
        scripts.findIndex(src => src.endsWith('/leaflet.js')) <
          scripts.findIndex(src => src.endsWith('/mapa.js'))
      );
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
  }
});

test('revisão: leitura parcial preserva bytes e bloqueia toda gravação na base inconsistente', async () => {
  const a = ambiente();
  const originais = await a.repositorio.listar();
  const base = JSON.parse(a.disco.get(a.CHAVE));
  base.ocorrencias[0].latitude = 'inválida';
  base.ocorrencias.push(null, { descricao: '<script>não renderizar</script>' });
  const bruto = JSON.stringify(base, null, 2);
  a.disco.set(a.CHAVE, bruto);
  const validos = await a.repositorio.listar();
  assert.equal(validos.length, 7);
  assert.equal(JSON.stringify(validos), JSON.stringify(originais.slice(1)));
  assert.equal(a.obterIntegridade().parcial, true);
  assert.match(a.obterIntegridade().mensagem, /bloqueados/);
  assert.equal(
    (await a.repositorio.buscarPorProtocolo(originais[1].protocolo)).id,
    originais[1].id
  );
  await assert.rejects(a.repositorio.criar(dados), /bloqueados/);
  await assert.rejects(
    a.repositorio.atualizar(originais[1].id, { status: 'Resolvida' }),
    /bloqueados/
  );
  assert.equal(a.disco.get(a.CHAVE), bruto);
  assert.equal((await ambiente(a.disco).repositorio.listar()).length, 7);
  assert.equal(a.disco.get(a.CHAVE), bruto);
});

test('revisão: conflitos de identidade são omitidos integralmente, sem escolher duplicata', async () => {
  const a = ambiente();
  const itens = await a.repositorio.listar();
  const base = {
    versao: 1,
    ocorrencias: [
      itens[0],
      { ...itens[1], id: itens[0].id, latitude: 999 },
      itens[2],
      { ...itens[3], protocolo: itens[2].protocolo },
      itens[4]
    ]
  };
  const bruto = JSON.stringify(base);
  a.disco.set(a.CHAVE, bruto);
  assert.deepEqual(
    Array.from(await a.repositorio.listar(), item => item.id),
    [itens[4].id]
  );
  assert.equal(a.disco.get(a.CHAVE), bruto);
});

test('revisão: contador inválido permite leitura mas não geração de protocolo; base íntegra libera operações', async () => {
  const a = ambiente();
  const itens = await a.repositorio.listar();
  const integro = a.disco.get(a.CHAVE);
  const base = JSON.parse(integro);
  base.sequencias = { 2026: -1 };
  const bruto = JSON.stringify(base);
  a.disco.set(a.CHAVE, bruto);
  assert.equal((await a.repositorio.listar()).length, itens.length);
  await assert.rejects(a.repositorio.criar(dados), /contador/);
  assert.equal(a.disco.get(a.CHAVE), bruto);
  a.disco.set(a.CHAVE, integro);
  await a.repositorio.listar();
  assert.equal(a.obterIntegridade().mensagem, '');
  assert.equal(a.obterIntegridade().exportavel, false);
  assert.ok(await a.repositorio.criar(dados));
});

test('revisão: exportação recupera texto exato mesmo com JSON inválido, sem contas ou sessão', async () => {
  const a = ambiente(new Map([['sgo:cidadaos:v1', 'CONTA-SECRETA']]), '', { admin: true });
  for (const bruto of [
    '  { inválido\r\n',
    '{"versao":99,"ocorrencias":[]}',
    '{"versao":1,"ocorrencias":[null]}'
  ]) {
    a.disco.set(a.CHAVE, bruto);
    await assert.rejects(a.repositorio.listar());
    const json = await a.repositorio.exportarRecuperacao();
    assert.equal(JSON.parse(json).conteudoBruto, bruto);
    assert.equal(JSON.parse(json).chave, a.CHAVE);
    assert.deepEqual(Object.keys(JSON.parse(json)), ['chave', 'conteudoBruto']);
    assert.ok(!json.includes('CONTA-SECRETA'));
    assert.equal(a.disco.get(a.CHAVE), bruto);
  }
  await assert.rejects(
    ambiente(a.disco).repositorio.exportarRecuperacao(),
    /Entre na administração/
  );
  await assert.rejects(
    ambiente(a.disco, 'leitura', { admin: true }).repositorio.exportarRecuperacao(),
    /bloqueou/
  );
  const vazio = ambiente(new Map(), '', { admin: true });
  await assert.rejects(vazio.repositorio.exportarRecuperacao(), /Não há dados/);
  assert.equal(vazio.disco.size, 0);
});

test('Etapa 1.7: legado, mudanças reais, evento combinado e persistência sem duplicação', async () => {
  const a = ambiente();
  const original = (await a.repositorio.listar())[0];
  assert.equal(original.historico, undefined);
  let item = await a.repositorio.atualizar(
    original.id,
    { status: 'Em análise', resposta: 'Em avaliação.' },
    original
  );
  assert.equal(item.historico.length, 1);
  assert.equal(item.historico[0].alteracoes.statusAnterior, 'Recebida');
  assert.equal(item.historico[0].alteracoes.statusNovo, 'Em análise');
  assert.equal(item.historico[0].alteracoes.respostaAtualizada, true);
  assert.equal(item.historico[0].data, item.dataAtualizacao);
  assert.equal(item.dataCriacao, original.dataCriacao);
  assert.equal(item.protocolo, original.protocolo);
  assert.equal(item.historico[0].ocorrenciaId, item.id);
  assert.ok(!JSON.stringify(item.historico).includes('Em avaliação.'));
  item = await a.repositorio.atualizar(item.id, { status: item.status, resposta: item.resposta });
  assert.equal(item.historico.length, 1);
  item = await a.repositorio.atualizar(item.id, { resposta: 'Equipe acionada.' });
  assert.equal(item.historico.length, 2);
  assert.equal(item.historico[1].alteracoes.statusNovo, undefined);
  item = await a.repositorio.atualizar(item.id, { resposta: '' });
  assert.equal(item.historico.length, 3);
  assert.equal(new Set(item.historico.map(e => e.id)).size, 3);
  assert.equal((await ambiente(a.disco).repositorio.buscarPorId(item.id)).historico.length, 3);
});

test('Etapa 1.7: falha de gravação não persiste status ou evento; nova tentativa cria só um evento', async () => {
  const a = ambiente();
  const original = await a.repositorio.criar(dados);
  const antes = a.disco.get(a.CHAVE);
  const b = ambiente(a.disco, 'escrita');
  await assert.rejects(b.repositorio.atualizar(original.id, { status: 'Resolvida' }), /salvar/);
  assert.equal(a.disco.get(a.CHAVE), antes);
  const salvo = await a.repositorio.atualizar(original.id, { status: 'Resolvida' });
  assert.equal(salvo.historico.length, 1);
  assert.equal(
    (await a.repositorio.atualizar(original.id, { status: 'Resolvida' })).historico.length,
    1
  );
});

test('Etapa 1.7: eventos inválidos e duplicados são preservados e impedem escrita', async () => {
  const a = ambiente();
  const original = (await a.repositorio.listar())[0];
  const atualizado = await a.repositorio.atualizar(original.id, { status: 'Resolvida' });
  const base = JSON.parse(a.disco.get(a.CHAVE));
  for (const mudar of [
    item => {
      item.historico.push(item.historico[0]);
    },
    item => {
      item.historico[0].ocorrenciaId = 'outra';
    },
    item => {
      item.historico[0].data = 'invalida';
    },
    item => {
      item.historico[0].alteracoes.statusNovo = 'Inexistente';
    },
    item => {
      item.historico = {};
    }
  ]) {
    const copia = JSON.parse(JSON.stringify(base));
    mudar(copia.ocorrencias.find(i => i.id === atualizado.id));
    const bruto = JSON.stringify(copia);
    a.disco.set(a.CHAVE, bruto);
    assert.equal((await a.repositorio.listar()).length, 7);
    await assert.rejects(a.repositorio.atualizar(atualizado.id, { status: 'Recebida' }));
    assert.equal(a.disco.get(a.CHAVE), bruto);
  }
});

test('Auditoria 2.0: datas invertidas e cadeia de status inconsistente são rejeitadas sem sobrescrever', async () => {
  const a = ambiente();
  const inicial = await a.repositorio.criar(dados);
  await a.repositorio.atualizar(inicial.id, { status: 'Em análise' });
  await a.repositorio.atualizar(inicial.id, { status: 'Resolvida' });
  const base = JSON.parse(a.disco.get(a.CHAVE));
  for (const mudar of [
    item => {
      item.dataAtualizacao = '2000-01-01T00:00:00Z';
      item.historico = [];
    },
    item => {
      item.historico[1].alteracoes.statusAnterior = 'Em andamento';
    },
    item => {
      item.status = 'Cancelada';
    }
  ]) {
    const copia = JSON.parse(JSON.stringify(base));
    mudar(copia.ocorrencias.find(item => item.id === inicial.id));
    const bruto = JSON.stringify(copia);
    a.disco.set(a.CHAVE, bruto);
    assert.equal((await a.repositorio.listar()).length, 8);
    await assert.rejects(a.repositorio.criar(dados));
    assert.equal(a.disco.get(a.CHAVE), bruto);
  }
});
