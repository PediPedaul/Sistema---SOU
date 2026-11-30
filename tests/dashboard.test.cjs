const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const contexto = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/storage.js'), 'utf8'), contexto);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/dashboard.js'), 'utf8'), contexto);
const api = contexto.window.SGODashboard;
const SGO = contexto.window.SGO;
function registro(indice, extras = {}) {
  return {
    id: 'teste-' + indice,
    protocolo: 'OC-2026-' + String(indice).padStart(4, '0'),
    tipo: SGO.TIPOS[indice % SGO.TIPOS.length],
    gravidade: SGO.GRAVIDADES[indice % 4],
    status: SGO.STATUS[indice % 5],
    descricao: 'Iluminação na praça',
    dataCriacao: new Date(2026, 10, 1 + indice, 12).toISOString(),
    dataAtualizacao: new Date(2026, 10, 1 + indice, 12).toISOString(),
    latitude: -28.67,
    longitude: -49.36,
    ...extras
  };
}
test('dashboard: indicadores e três distribuições usam toda a base, sem confundir status e gravidade', () => {
  const registros = Array.from({ length: 20 }, (_, i) => registro(i));
  const antes = JSON.stringify(registros);
  const dados = api.analisar(registros, new Date(2026, 11, 1).getTime());
  assert.equal(dados.total, 20);
  assert.equal(dados.taxa, 20);
  assert.equal(dados.prioridade, 10);
  assert.equal(dados.aguardando, 8);
  assert.equal(dados.antigas, 12);
  for (const campo of ['status', 'tipos', 'gravidades'])
    assert.equal(
      dados[campo].reduce((s, i) => s + i.valor, 0),
      20
    );
  assert.equal(JSON.stringify(registros), antes);
});
test('dashboard: base vazia e limite de sete dias não geram divisão por zero nem falsas pendências', () => {
  const dados = api.analisar([]);
  assert.equal(dados.total, 0);
  assert.equal(dados.taxa, null);
  assert.equal(dados.antigas, 0);
  assert.ok(dados.status.every(i => i.valor === 0));
  const agora = Date.parse('2026-11-16T12:00:00Z');
  const item = registro(1, { status: 'Em análise', dataCriacao: '2026-11-09T12:00:00Z' });
  assert.equal(api.antiga(item, agora), true);
  assert.equal(api.antiga(item, agora - 1), false);
  for (const status of ['Resolvida', 'Cancelada'])
    assert.equal(api.antiga({ ...item, status }, agora), false);
  assert.equal(api.idade({ ...item, dataCriacao: '2027-01-01T00:00:00Z' }, agora), 0);
});
test('dashboard: filtros combinados e datas locais incluem o último instante do dia final', () => {
  const local = (dia, h, m, s, ms) => new Date(2026, 10, dia, h, m, s, ms).toISOString();
  const base = registro(1, { tipo: 'Buraco na via', status: 'Recebida', gravidade: 'Alta' });
  const itens = [
    registro(1, { ...base, dataCriacao: local(5, 0, 0, 0, 0) }),
    registro(2, { ...base, id: 'outro', dataCriacao: local(5, 23, 59, 59, 999) }),
    registro(3, { ...base, id: 'fora', dataCriacao: local(6, 0, 0, 0, 0) })
  ];
  const criterio = {
    inicio: '2026-11-05',
    fim: '2026-11-05',
    tipo: base.tipo,
    gravidade: 'Alta',
    status: 'Recebida',
    busca: ' OC - 2026 - 0001 '
  };
  assert.equal(api.selecionar(itens, criterio).length, 2);
  assert.equal(api.selecionar(itens, { ...criterio, status: 'Resolvida' }).length, 0);
  assert.equal(api.selecionar(itens, { busca: 'iluminacao' }).length, 3);
  assert.equal(api.selecionar(itens, { inicio: '2026-11-06' }).length, 1);
});
test('dashboard: períodos invertidos e datas inexistentes são rejeitados', () => {
  for (const criterio of [
    { inicio: '2026-11-10', fim: '2026-11-01' },
    { inicio: '2026-02-30' },
    { fim: '2026-13-01' },
    { inicio: 'texto' },
    { fim: '2026-2-1' }
  ])
    assert.throws(() => api.selecionar([], criterio), /data|período/i);
  assert.equal(api.selecionar([], { inicio: '2024-02-29' }).length, 0);
});
test('dashboard: seis ordenações têm desempate estável e não modificam os objetos originais', () => {
  const itens = [registro(3), registro(2), registro(1), registro(4)];
  const antes = JSON.stringify(itens);
  const ids = ordem => Array.from(api.selecionar(itens, { ordem }), i => i.id);
  assert.deepEqual(ids('recentes'), ['teste-4', 'teste-3', 'teste-2', 'teste-1']);
  assert.deepEqual(ids('antigas'), ['teste-1', 'teste-2', 'teste-3', 'teste-4']);
  assert.deepEqual(ids('gravidade-desc'), ['teste-3', 'teste-2', 'teste-1', 'teste-4']);
  assert.deepEqual(ids('gravidade-asc'), ['teste-4', 'teste-1', 'teste-2', 'teste-3']);
  assert.deepEqual(ids('status'), ['teste-1', 'teste-2', 'teste-3', 'teste-4']);
  assert.deepEqual(ids('protocolo'), ['teste-1', 'teste-2', 'teste-3', 'teste-4']);
  const empatados = itens.map(i => ({
    ...i,
    dataCriacao: itens[0].dataCriacao,
    gravidade: 'Alta',
    status: 'Recebida'
  }));
  assert.deepEqual(
    Array.from(api.selecionar(empatados), i => i.id),
    ['teste-1', 'teste-2', 'teste-3', 'teste-4']
  );
  assert.equal(JSON.stringify(itens), antes);
});
test('dashboard: paginação oferece 10, 25 e 50, ajusta páginas reduzidas e aceita resultado vazio', () => {
  const itens = Array.from({ length: 57 }, (_, i) => registro(i));
  assert.equal(api.paginar(itens).registros.length, 10);
  assert.equal(api.paginar(itens, 6).registros.length, 7);
  assert.equal(api.paginar(itens, 99).atual, 6);
  assert.equal(api.paginar(itens, 3, 25).registros.length, 7);
  assert.equal(api.paginar(itens, 2, 50).registros.length, 7);
  assert.equal(api.paginar([], 99).totalPaginas, 0);
  assert.equal(api.paginar([], 99).atual, 0);
  assert.equal(api.paginar(itens, -1, 17).registros.length, 10);
});
test('dashboard: CSV com BOM, delimitadores e fórmulas neutralizadas contém só colunas autorizadas', () => {
  for (const texto of [
    '=SUM(1)',
    '+cmd',
    '-cmd',
    '@formula',
    '  =1',
    '\ttexto',
    '\rtexto',
    '\ntexto'
  ])
    assert.ok(api.celulaCsv(texto).startsWith('"\''));
  assert.equal(api.celulaCsv(-28.67), '"-28,67"');
  assert.equal(api.celulaCsv('Tipo; "especial"\nlinha'), '"Tipo; ""especial""\nlinha"');
  const item = registro(1, {
    tipo: '=1',
    descricao: 'DESCRICAO_SECRETA',
    resposta: 'RESPOSTA_SECRETA',
    usuarioId: 'USUARIO_SECRETO',
    anexosIds: ['ANEXO_SECRETO'],
    historico: ['EVENTO_SECRETO']
  });
  const csv = api.exportarCsv([item]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes('Data de criação'));
  assert.ok(csv.includes('Última atualização'));
  assert.ok(csv.includes('";"\'=1";'));
  assert.ok(csv.endsWith('\r\n'));
  for (const segredo of [
    'DESCRICAO_SECRETA',
    'RESPOSTA_SECRETA',
    'USUARIO_SECRETO',
    'ANEXO_SECRETO',
    'EVENTO_SECRETO'
  ])
    assert.ok(!csv.includes(segredo));
  assert.equal(api.exportarCsv([]).split('\r\n').length, 2);
});
