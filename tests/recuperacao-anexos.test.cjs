const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ambiente, criarIndexedDB, criarLocks, imagem } = require('./helpers/anexos.cjs');
const CHAVE = 'sgo:ocorrencias:v1';
const dados = {
  tipo: 'Buraco na via',
  gravidade: 'Alta',
  descricao: 'Teste de recuperação.',
  latitude: -28.67,
  longitude: -49.36
};
const admin = () => new Map([['sgo:adminLogado', 'true']]);
async function interromper(a, quantidade = 1) {
  await a.repo.listar();
  const ano = new Date().getFullYear();
  return a.api.preparar(
    { id: `OC-${ano}-0009`, dataCriacao: new Date().toISOString() },
    Array.from({ length: quantidade }, (_, i) => imagem(`pendente-${i}.png`))
  );
}

test('pós-2.1 A: envio normal confirma Blobs e diário próprios, persiste e não aparece como pendente', async () => {
  const a = ambiente({ sessao: admin() });
  const registro = await a.repo.criar(dados, [imagem()]);
  assert.equal((await a.repo.listarFotografiasPendentes()).length, 0);
  const b = ambiente({ disco: a.disco, idb: a.idb, sessao: admin() });
  const reaberto = await b.repo.buscarPorProtocolo(registro.protocolo);
  assert.equal((await b.api.listar(reaberto))[0].id, registro.anexosIds[0]);
  assert.equal(a.idb.dados.get('pendencias').size, 0);
});

test('pós-2.1 B: interrupção preserva bytes e identifica arquivos sem presumir vínculo', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a, 2);
  const original = a.disco.get(CHAVE);
  const bytes = await a.idb.dados.get('fotografias').get(lote.anexosIds[0]).blob.arrayBuffer();
  await assert.rejects(a.repo.recuperarAnexos(), /preservados.*não impede/);
  const pendentes = await a.repo.listarFotografiasPendentes();
  assert.equal(pendentes.length, 2);
  assert.equal(pendentes[0].ocorrenciaId, undefined);
  assert.equal(pendentes[0].blob, undefined);
  assert.deepEqual(
    await (await a.repo.copiarFotografiaPendente(lote.anexosIds[0])).blob.arrayBuffer(),
    bytes
  );
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(a.idb.dados.get('fotografias').size, 2);
});

test('pós-2.1 C: novo envio independente funciona mesmo reutilizando protocolo de tentativa interrompida', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  const bytes = await (await a.repo.copiarFotografiaPendente(lote.anexosIds[0])).blob.arrayBuffer();
  const registro = await a.repo.criar(dados, [imagem('nova.png')]);
  assert.equal(registro.id, lote.ocorrenciaId);
  assert.notEqual(registro.anexosIds[0], lote.anexosIds[0]);
  assert.equal((await a.api.listar(registro))[0].nomeArquivo, 'nova.png');
  assert.equal((await a.repo.listarFotografiasPendentes())[0].id, lote.anexosIds[0]);
  assert.deepEqual(
    await (await a.repo.copiarFotografiaPendente(lote.anexosIds[0])).blob.arrayBuffer(),
    bytes
  );
  assert.equal(a.idb.dados.get('pendencias').size, 1);
  assert.equal((await a.repo.listar()).length, 9);
});

test('pós-2.1 C: diário antigo inconsistente também não contamina nem bloqueia o lote novo', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  a.idb.dados.get('pendencias').get(lote.id).anexosIds = 'inválido';
  const novo = await a.repo.criar(dados, [imagem('nova.png')]);
  assert.equal((await a.api.listar(novo))[0].nomeArquivo, 'nova.png');
  assert.ok(a.idb.dados.get('fotografias').has(lote.anexosIds[0]));
  assert.equal(a.idb.dados.get('pendencias').get(lote.id).anexosIds, 'inválido');
});

test('pós-2.1 D: recuperação exige administração e Web Locks sem alterar arquivos', async () => {
  const a = ambiente();
  const lote = await interromper(a);
  const id = lote.anexosIds[0];
  await assert.rejects(a.repo.listarFotografiasPendentes(), /Entre na administração/);
  await assert.rejects(a.repo.copiarFotografiaPendente(id), /Entre na administração/);
  await assert.rejects(a.repo.descartarFotografiaPendente(id, id), /Entre na administração/);
  const semLocks = ambiente({ disco: a.disco, idb: a.idb, sessao: admin(), locks: null });
  await assert.rejects(semLocks.repo.descartarFotografiaPendente(id, id), /Web Locks/);
  assert.equal(a.idb.dados.get('fotografias').size, 1);
});

test('pós-2.1 D: cópia recupera órfãos sem diário, sem remover nem associar arquivos', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  a.idb.dados.get('pendencias').clear();
  const original = a.disco.get(CHAVE);
  for (let i = 0; i < 2; i++) {
    assert.equal((await a.repo.listarFotografiasPendentes()).length, 1);
    assert.equal((await a.repo.copiarFotografiaPendente(lote.anexosIds[0])).id, lote.anexosIds[0]);
  }
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(a.idb.dados.get('fotografias').size, 1);
});

test('pós-2.1 D: descarte exige confirmação do ID individual e conserva os demais Blobs e referências', async () => {
  const a = ambiente({ sessao: admin() });
  const vinculado = await a.repo.criar(dados, [imagem('confirmada.png')]);
  const lote = await interromper(a, 2);
  const [id, outro] = lote.anexosIds;
  const original = a.disco.get(CHAVE);
  await assert.rejects(a.repo.descartarFotografiaPendente(id), /individualmente/);
  await assert.rejects(a.repo.descartarFotografiaPendente(id, outro), /individualmente/);
  assert.equal(a.idb.dados.get('fotografias').size, 3);
  await a.repo.descartarFotografiaPendente(id, id);
  assert.equal(a.idb.dados.get('fotografias').has(id), false);
  assert.ok(a.idb.dados.get('fotografias').has(outro));
  assert.deepEqual(Array.from(a.idb.dados.get('pendencias').get(lote.id).anexosIds), [outro]);
  assert.equal((await a.api.listar(vinculado)).length, 1);
  assert.equal(a.disco.get(CHAVE), original);
  await a.repo.descartarFotografiaPendente(outro, outro);
  assert.equal(a.idb.dados.get('pendencias').size, 0);
});

test('pós-2.1 D: arquivo referenciado não é exposto nem descartado, inclusive com proprietário inconsistente', async () => {
  const a = ambiente({ sessao: admin() });
  const registro = await a.repo.criar(dados, [imagem()]);
  const id = registro.anexosIds[0];
  a.idb.dados.get('fotografias').get(id).ocorrenciaId = 'outro';
  assert.equal((await a.repo.listarFotografiasPendentes()).length, 0);
  await assert.rejects(a.repo.copiarFotografiaPendente(id), /vinculada/);
  await assert.rejects(a.repo.descartarFotografiaPendente(id, id), /vinculada/);
  assert.ok(a.idb.dados.get('fotografias').has(id));
});

test('pós-2.1 E: falha localStorage e nova tentativa preservam pendências, sem duplicar ocorrência', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  const original = a.disco.get(CHAVE);
  a.falhas.localWrite = true;
  await assert.rejects(a.repo.criar(dados, [imagem('falha.png')]), /salvar os dados/);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(a.idb.dados.get('fotografias').size, 1);
  a.falhas.localWrite = false;
  await a.repo.criar(dados, [imagem('nova.png')]);
  assert.equal((await a.repo.listar()).length, 9);
  assert.ok(a.idb.dados.get('fotografias').has(lote.anexosIds[0]));
});

test('pós-2.1 E: associação não confirmada recusa sucesso e desfaz somente o lote atual', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  const original = a.disco.get(CHAVE);
  a.idb.estado.aoConcluir = (lojas, modo, banco) => {
    if (modo !== 'readwrite' || !lojas.includes('fotografias')) return;
    a.idb.estado.aoConcluir = null;
    for (const [id, foto] of banco.get('fotografias'))
      if (!lote.anexosIds.includes(id)) foto.ocorrenciaId = 'errada';
  };
  await assert.rejects(
    a.repo.criar(dados, [imagem('adulterada.png')]),
    /confirmar a associação.*não foi salva/
  );
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(a.idb.dados.get('fotografias').size, 1);
  assert.ok(a.idb.dados.get('fotografias').has(lote.anexosIds[0]));
  assert.ok(await a.repo.criar(dados, [imagem('reenvio.png')]));
});

test('pós-2.1 E: falha de leitura da confirmação recusa sucesso e permite repetir', async () => {
  const a = ambiente({ sessao: admin() });
  await a.repo.listar();
  const original = a.disco.get(CHAVE);
  a.idb.estado.aoConcluir = (lojas, modo) => {
    if (modo === 'readwrite' && lojas.includes('fotografias')) {
      a.idb.estado.aoConcluir = null;
      a.idb.estado.falharLeitura = true;
    }
  };
  await assert.rejects(a.repo.criar(dados, [imagem()]), /confirmar a associação/);
  assert.equal(a.disco.get(CHAVE), original);
  a.idb.estado.falharLeitura = false;
  await a.repo.criar(dados, [imagem()]);
  assert.equal((await a.repo.listar()).length, 9);
});

test('pós-2.1 E: rollback preserva lote que passou a ter referência durante uma alteração externa', async () => {
  const a = ambiente({ sessao: admin() });
  await a.repo.listar();
  let fotoId;
  a.idb.estado.aoConcluir = (lojas, modo, banco) => {
    if (modo !== 'readwrite' || !lojas.includes('fotografias')) return;
    a.idb.estado.aoConcluir = null;
    fotoId = Array.from(banco.get('fotografias').keys())[0];
    const base = JSON.parse(a.disco.get(CHAVE));
    base.ocorrencias[0].anexosIds = [fotoId];
    a.disco.set(CHAVE, JSON.stringify(base));
  };
  await assert.rejects(
    a.repo.criar(dados, [imagem()]),
    /registros mudaram.*arquivos foram preservados/i
  );
  assert.ok(a.idb.dados.get('fotografias').has(fotoId));
  assert.equal(a.idb.dados.get('pendencias').size, 1);
  assert.equal((await a.repo.listar()).length, 8);
});

test('pós-2.1 E: falha de commit no descarte é atômica e a repetição exige nova confirmação', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a, 2);
  const id = lote.anexosIds[0];
  a.idb.estado.falharEscrita = 'UnknownError';
  await assert.rejects(a.repo.descartarFotografiaPendente(id, id), /fotografias/);
  assert.equal(a.idb.dados.get('fotografias').size, 2);
  assert.equal(a.idb.dados.get('pendencias').get(lote.id).anexosIds.length, 2);
  a.idb.estado.falharEscrita = false;
  await assert.rejects(a.repo.descartarFotografiaPendente(id), /individualmente/);
  await a.repo.descartarFotografiaPendente(id, id);
  assert.equal(a.idb.dados.get('fotografias').size, 1);
});

test('pós-2.1 E: base inválida ou ilegível impede recuperação destrutiva, preservando bytes', async () => {
  for (const invalida of [
    '{JSON',
    JSON.stringify({ versao: 1, ocorrencias: [{ anexosIds: ['invalido'] }] })
  ]) {
    const a = ambiente({ sessao: admin() });
    const lote = await interromper(a);
    a.disco.set(CHAVE, invalida);
    await assert.rejects(a.repo.listarFotografiasPendentes());
    await assert.rejects(a.repo.descartarFotografiaPendente(lote.anexosIds[0], lote.anexosIds[0]));
    assert.equal(a.disco.get(CHAVE), invalida);
    assert.equal(a.idb.dados.get('fotografias').size, 1);
  }
});

test('pós-2.1 E: releitura imediatamente antes do descarte protege referência criada durante a espera', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a);
  const id = lote.anexosIds[0];
  await a.repo.listarFotografiasPendentes();
  // A leitura da base no callback da transação precisa detectar a alteração externa.
  a.idb.estado.antesPedido = (loja, operacao) => {
    if (loja !== 'pendencias' || operacao !== 'getAll') return;
    const base = JSON.parse(a.disco.get(CHAVE));
    base.ocorrencias[0].anexosIds = [id];
    a.disco.set(CHAVE, JSON.stringify(base));
  };
  await assert.rejects(a.repo.descartarFotografiaPendente(id, id), /vinculada/);
  assert.ok(a.idb.dados.get('fotografias').has(id));
  assert.ok(a.idb.dados.get('pendencias').has(lote.id));
});

test('pós-2.1 E: logout durante cópia ou descarte interrompe o acesso e conserva arquivos', async () => {
  for (const acao of ['copiar', 'descartar']) {
    const a = ambiente({ sessao: admin() });
    const lote = await interromper(a);
    const id = lote.anexosIds[0];
    a.idb.estado.antesPedido = () => a.sessao.clear();
    const resultado =
      acao === 'copiar'
        ? a.repo.copiarFotografiaPendente(id)
        : a.repo.descartarFotografiaPendente(id, id);
    await assert.rejects(resultado, /Entre na administração/);
    assert.ok(a.idb.dados.get('fotografias').has(id));
  }
});

test('pós-2.1 E: duas abas coordenam novos envios e recuperação sem listar o lote ativo', async () => {
  const idb = criarIndexedDB(),
    disco = new Map(),
    locks = criarLocks();
  const a = ambiente({ idb, disco, locks, sessao: admin() });
  const b = ambiente({ idb, disco, locks, sessao: admin() });
  const lote = await interromper(a);
  const [um, pendentes, dois] = await Promise.all([
    a.repo.criar(dados, [imagem('um.png')]),
    b.repo.listarFotografiasPendentes(),
    b.repo.criar(dados, [imagem('dois.png')])
  ]);
  assert.deepEqual(
    Array.from(pendentes, foto => foto.id),
    Array.from(lote.anexosIds)
  );
  assert.notEqual(um.protocolo, dois.protocolo);
  assert.equal((await a.api.listar(um))[0].nomeArquivo, 'um.png');
  assert.equal((await b.api.listar(dois))[0].nomeArquivo, 'dois.png');
  assert.equal((await b.repo.listar()).length, 10);
});

test('pós-2.1 E: legado sem anexos continua íntegro após recuperação e novo cadastro', async () => {
  const a = ambiente({ sessao: admin() });
  const antigos = JSON.stringify(await a.repo.listar());
  const lote = await interromper(a);
  await a.repo.descartarFotografiaPendente(lote.anexosIds[0], lote.anexosIds[0]);
  await a.repo.criar(dados, [imagem()]);
  assert.equal(JSON.stringify((await a.repo.listar()).slice(0, 8)), antigos);
});

test('pós-2.1 E: cópia de Blob ausente ou inválido informa falha sem apagar diário nem demais fotos', async () => {
  const a = ambiente({ sessao: admin() });
  const lote = await interromper(a, 2);
  const [id, outro] = lote.anexosIds;
  a.idb.dados.get('fotografias').get(id).tipoMime = 'text/html';
  await assert.rejects(a.repo.copiarFotografiaPendente(id), /não pôde ser recuperado/);
  await assert.rejects(a.repo.copiarFotografiaPendente('f'.repeat(32)), /não pôde ser recuperado/);
  assert.ok(a.idb.dados.get('fotografias').has(outro));
  assert.equal(a.idb.dados.get('fotografias').size, 2);
  assert.equal(a.idb.dados.get('pendencias').size, 1);
});
