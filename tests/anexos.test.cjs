const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ambiente, criarIndexedDB, criarLocks, imagem, File } = require('./helpers/anexos.cjs');
const CHAVE = 'sgo:ocorrencias:v1';
const dados = {
  tipo: 'Buraco na via',
  gravidade: 'Alta',
  descricao: 'Teste de fotografias.',
  latitude: -28.67,
  longitude: -49.36
};
const quantidade = (a, loja) => a.idb.dados.get(loja)?.size || 0;

test('anexos: tipos, assinaturas, tamanho, quantidade, repetição e decodificação são validados', async () => {
  const a = ambiente();
  await a.api.validarArquivos([
    imagem('a.jpg', 'image/jpeg'),
    imagem(),
    imagem('a.webp', 'image/webp')
  ]);
  assert.equal(a.urls.size, 0);
  await assert.rejects(a.api.validarArquivos([imagem(), imagem()]), /já foi selecionada/);
  await assert.rejects(
    a.api.validarArquivos(Array.from({ length: 4 }, (_, i) => imagem(`${i}.png`))),
    /três/
  );
  for (const tipo of [
    'image/svg+xml',
    'image/gif',
    'application/pdf',
    'application/octet-stream',
    ''
  ])
    await assert.rejects(a.api.validarArquivo(imagem('foto.jpg', tipo)), /Formato/);
  await assert.rejects(
    a.api.validarArquivo(new File(['<svg></svg>'], 'foto.png', { type: 'image/png' })),
    /conteúdo/
  );
  await assert.rejects(
    a.api.validarArquivo(new File([], 'vazio.jpg', { type: 'image/jpeg' })),
    /vazio/
  );
  await assert.rejects(
    a.api.validarArquivo(
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.png', { type: 'image/png' })
    ),
    /5 MB/
  );
  assert.throws(
    () =>
      a.api.validarLimites(
        Array.from({ length: 3 }, () => ({ type: 'image/png', size: 6 * 1024 * 1024 }))
      ),
    /5 MB|15 MB/
  );
  a.api.validarLimites(
    Array.from({ length: 3 }, () => ({ type: 'image/png', size: 5 * 1024 * 1024 }))
  );
  a.falhas.decode = true;
  await assert.rejects(a.api.validarArquivo(imagem('indecodificavel.png')), /decodificar/);
  assert.equal(a.urls.size, 0);
});

test('anexos: três Blobs persistem pelo ID, sem binários no localStorage, e resistem à edição administrativa', async () => {
  const a = ambiente();
  const antigos = JSON.stringify(await a.repo.listar());
  const arquivos = [
    imagem('um.png'),
    imagem('dois.jpg', 'image/jpeg'),
    imagem('tres.webp', 'image/webp')
  ];
  const registro = await a.repo.criar(dados, arquivos);
  assert.equal(registro.anexosIds.length, 3);
  assert.equal(registro.usuarioId, a.pessoa.id);
  assert.equal(quantidade(a, 'fotografias'), 3);
  assert.equal(quantidade(a, 'pendencias'), 0);
  assert.ok(!a.disco.get(CHAVE).includes('base64'));
  assert.ok(!a.disco.get(CHAVE).includes('blob'));
  const b = ambiente({ disco: a.disco, idb: a.idb });
  const salvo = await b.repo.buscarPorProtocolo(registro.protocolo);
  const fotos = await b.api.listar(salvo);
  assert.equal(fotos.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.equal(fotos[i].ocorrenciaId, registro.id);
    assert.equal(fotos[i].nomeArquivo, arquivos[i].name);
    assert.deepEqual(
      new Uint8Array(await fotos[i].blob.arrayBuffer()),
      new Uint8Array(await arquivos[i].arrayBuffer())
    );
  }
  assert.deepEqual(
    a.idb.leituras.filter(item => item[0] === 'fotografias').map(item => item[1]),
    [...registro.anexosIds, ...registro.anexosIds] // Confirmação do envio e consulta após reabrir.
  );
  await b.repo.atualizar(
    salvo.id,
    { status: 'Resolvida', resposta: 'Reparo concluído.', anexosIds: [] },
    salvo
  );
  assert.equal((await b.api.listar(await b.repo.buscarPorId(salvo.id))).length, 3);
  assert.equal(JSON.stringify((await b.repo.listar()).slice(0, 8)), antigos);
});

test('anexos: falha no commit do IndexedDB aborta todos os Blobs; nova tentativa gera um único registro', async () => {
  const a = ambiente();
  await a.repo.listar();
  const original = a.disco.get(CHAVE);
  a.idb.estado.falharEscrita = 'QuotaExceededError';
  await assert.rejects(a.repo.criar(dados, [imagem('a.png'), imagem('b.png')]), /espaço/);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(quantidade(a, 'fotografias'), 0);
  assert.equal(quantidade(a, 'pendencias'), 0);
  a.idb.estado.falharEscrita = false;
  const salvo = await a.repo.criar(dados, [imagem()]);
  assert.match(salvo.protocolo, /-0009$/);
  assert.equal((await a.repo.listar()).length, 9);
});

test('anexos: falha do localStorage desfaz apenas o lote novo e preserva ocorrências anteriores', async () => {
  const a = ambiente();
  const antigo = await a.repo.criar(dados, [imagem('antiga.png')]);
  const original = a.disco.get(CHAVE);
  a.falhas.localWrite = true;
  await assert.rejects(a.repo.criar(dados, [imagem('nova.png')]), /salvar os dados/);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(quantidade(a, 'fotografias'), 1);
  assert.equal((await a.api.listar(antigo)).length, 1);
  assert.equal(quantidade(a, 'pendencias'), 0);
});

test('anexos: limpeza que falha preserva preparação e fotos confirmadas para revisão', async () => {
  const a = ambiente();
  const antigo = await a.repo.criar(dados, [imagem('antiga.png')]);
  const original = a.disco.get(CHAVE);
  a.idb.estado.aoConcluir = (lojas, modo) => {
    if (modo === 'readwrite' && lojas.includes('fotografias')) {
      a.falhas.localWrite = true;
      a.idb.estado.falharEscrita = 'QuotaExceededError';
    }
  };
  await assert.rejects(a.repo.criar(dados, [imagem('nova.png')]), /limpeza.*pendente/);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(quantidade(a, 'pendencias'), 1);
  a.idb.estado.aoConcluir = null;
  a.idb.estado.falharEscrita = false;
  const reaberto = ambiente({ disco: a.disco, idb: a.idb });
  await assert.rejects(reaberto.repo.recuperarAnexos(), /preservados/);
  assert.equal(quantidade(a, 'pendencias'), 1);
  assert.equal(quantidade(a, 'fotografias'), 2);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal((await reaberto.api.listar(antigo)).length, 1);
});

test('anexos: interrupção antes do localStorage preserva preparação; depois do commit conserva fotos', async () => {
  let a = ambiente();
  await a.repo.listar();
  const original = a.disco.get(CHAVE);
  await a.api.preparar({ id: 'preparacao-interrompida', dataCriacao: new Date().toISOString() }, [
    imagem()
  ]);
  assert.equal(quantidade(a, 'fotografias'), 1);
  await assert.rejects(
    ambiente({ disco: a.disco, idb: a.idb }).repo.recuperarAnexos(),
    /preservados/
  );
  assert.equal(quantidade(a, 'fotografias'), 1);
  assert.equal(quantidade(a, 'pendencias'), 1);
  assert.equal(a.disco.get(CHAVE), original);
  // Outro ambiente isolado verifica a interrupção após o commit, sem apagar a preparação anterior.
  a = ambiente();
  a.idb.estado.aoConcluir = (lojas, modo) => {
    if (modo === 'readwrite' && lojas.includes('fotografias'))
      a.idb.estado.falharEscrita = 'UnknownError';
  };
  const salvo = await a.repo.criar(dados, [imagem()]);
  assert.equal(quantidade(a, 'pendencias'), 1);
  assert.equal((await a.repo.listar()).length, 9);
  a.idb.estado.aoConcluir = null;
  a.idb.estado.falharEscrita = false;
  await a.repo.recuperarAnexos();
  assert.equal(quantidade(a, 'pendencias'), 0);
  assert.equal((await a.api.listar(salvo)).length, 1);
});

test('anexos: mudança de sessão ou do texto da base durante gravação cancela sem sobrescrever', async () => {
  for (const mudarSessao of [true, false]) {
    const a = ambiente();
    await a.repo.listar();
    let esperado = a.disco.get(CHAVE);
    a.idb.estado.aoConcluir = (lojas, modo) => {
      if (modo !== 'readwrite' || !lojas.includes('fotografias')) return;
      a.idb.estado.aoConcluir = null;
      if (mudarSessao) a.pessoa.id = null;
      else {
        esperado += ' ';
        a.disco.set(CHAVE, esperado);
      }
    };
    await assert.rejects(
      a.repo.criar(dados, [imagem()]),
      mudarSessao ? /conta ativa mudou/ : /registros mudaram/
    );
    assert.equal(a.disco.get(CHAVE), esperado);
    assert.equal(quantidade(a, 'fotografias'), 0);
  }
});

test('anexos: indisponibilidade, bloqueio e erro de leitura não impedem cadastro sem fotos nem legado', async () => {
  const a = ambiente({ idb: null });
  const sem = await a.repo.criar(dados);
  assert.equal((await a.api.listar(sem)).length, 0);
  await assert.rejects(a.repo.criar(dados, [imagem()]), /IndexedDB/);
  const semLocks = ambiente({ locks: null });
  await assert.rejects(semLocks.repo.criar(dados, [imagem()]), /Web Locks/);
  assert.ok(await semLocks.repo.criar(dados));
  const bloqueado = ambiente({ idb: criarIndexedDB({ bloqueado: true }) });
  await assert.rejects(bloqueado.repo.criar(dados, [imagem()]), /Feche outras abas/);
  const negado = ambiente({ idb: criarIndexedDB({ falharAbertura: true }) });
  await assert.rejects(negado.repo.criar(dados, [imagem()]), /permissões/);
  const leitura = ambiente();
  const salvo = await leitura.repo.criar(dados, [imagem()]);
  leitura.idb.estado.falharLeitura = true;
  await assert.rejects(leitura.api.listar(salvo), /fotografias/);
  assert.equal((await leitura.repo.buscarPorId(salvo.id)).id, salvo.id);
});

test('anexos: fotos ausentes ou com vínculo incorreto geram erro separado dos dados da ocorrência', async () => {
  const a = ambiente();
  const salvo = await a.repo.criar(dados, [imagem()]);
  const foto = a.idb.dados.get('fotografias').get(salvo.anexosIds[0]);
  foto.ocorrenciaId = 'outra';
  await assert.rejects(a.api.listar(salvo), /não estão disponíveis/);
  a.idb.dados.get('fotografias').clear();
  await assert.rejects(a.api.listar(salvo), /não estão disponíveis/);
  assert.equal((await a.repo.buscarPorId(salvo.id)).protocolo, salvo.protocolo);
});

test('anexos: duas abas serializam gravação e visitante mantém proprietário nulo', async () => {
  const disco = new Map(),
    idb = criarIndexedDB(),
    locks = criarLocks();
  const a = ambiente({ disco, idb, locks, pessoa: { id: null } });
  const b = ambiente({ disco, idb, locks });
  const [um, dois] = await Promise.all([
    a.repo.criar(dados, [imagem()]),
    b.repo.criar(dados, [imagem()])
  ]);
  assert.notEqual(um.protocolo, dois.protocolo);
  assert.equal(um.usuarioId, null);
  assert.equal((await a.api.listar(um)).length, 1);
  assert.equal((await b.api.listar(dois)).length, 1);
  assert.equal(quantidade(a, 'fotografias'), 2);
  assert.equal((await b.repo.listar()).length, 10);
});

test('anexos: referências inválidas não são sobrescritas e base inconsistente impede limpeza pendente', async () => {
  const a = ambiente();
  const salvo = await a.repo.criar(dados, [imagem()]);
  await a.api.preparar({ id: 'nao-confirmada', dataCriacao: new Date().toISOString() }, [
    imagem('pendente.png')
  ]);
  const base = JSON.parse(a.disco.get(CHAVE));
  base.ocorrencias.find(item => item.id === salvo.id).anexosIds = ['id-invalido'];
  const original = JSON.stringify(base);
  a.disco.set(CHAVE, original);
  assert.equal((await a.repo.listar()).length, 8);
  await assert.rejects(a.repo.recuperarAnexos(), /inválidos/);
  await assert.rejects(a.repo.criar(dados, [imagem()]), /inválidos/);
  assert.equal(a.disco.get(CHAVE), original);
  assert.equal(quantidade(a, 'fotografias'), 2);
  assert.equal(quantidade(a, 'pendencias'), 1);
});

test('Auditoria 2.0: diário inconsistente não pode excluir fotos de outra ocorrência nem lotes anteriores', async () => {
  const a = ambiente();
  await a.repo.listar();
  const dataCriacao = new Date().toISOString();
  a.idb.estado.aoConcluir = (lojas, modo) => {
    if (modo === 'readwrite' && lojas.includes('fotografias'))
      a.idb.estado.falharEscrita = 'UnknownError';
  };
  await a.repo.criar(dados, [imagem('um.png')]);
  a.idb.estado.aoConcluir = null;
  a.idb.estado.falharEscrita = false;
  const primeiro = Array.from(a.idb.dados.get('pendencias').values())[0];
  const segundo = await a.api.preparar({ id: 'temporario-2', dataCriacao }, [imagem('dois.png')]);
  const diario = a.idb.dados.get('pendencias');
  diario.get(segundo.id).anexosIds = [primeiro.anexosIds[0]];
  const fotos = Array.from(a.idb.dados.get('fotografias').keys());
  await assert.rejects(a.repo.recuperarAnexos(), /inconsisten|preservad/i);
  assert.deepEqual(Array.from(a.idb.dados.get('fotografias').keys()), fotos);
  assert.equal(diario.size, 2);
});

test('Auditoria 2.0: Blobs órfãos sem diário são preservados na recuperação', async () => {
  const a = ambiente();
  const item = await a.repo.criar(dados, [imagem()]);
  a.disco.set(CHAVE, JSON.stringify({ versao: 1, ocorrencias: [] }));
  await a.repo.recuperarAnexos();
  assert.ok(a.idb.dados.get('fotografias').has(item.anexosIds[0]));
});

test('Auditoria 2.0: pendência confirmada com Blob ausente ou vínculo adulterado não é apagada', async () => {
  for (const falha of ['ausente', 'vinculo', 'formato']) {
    const a = ambiente();
    a.idb.estado.aoConcluir = (lojas, modo) => {
      if (modo === 'readwrite' && lojas.includes('fotografias'))
        a.idb.estado.falharEscrita = 'UnknownError';
    };
    const registro = await a.repo.criar(dados, [imagem()]);
    a.idb.estado.aoConcluir = null;
    a.idb.estado.falharEscrita = false;
    const diario = Array.from(a.idb.dados.get('pendencias').values())[0];
    const fotoId = registro.anexosIds[0];
    if (falha === 'ausente') a.idb.dados.get('fotografias').delete(fotoId);
    if (falha === 'vinculo') a.idb.dados.get('fotografias').get(fotoId).ocorrenciaId = 'outra';
    if (falha === 'formato') diario.anexosIds = 'invalido';
    const original = a.disco.get(CHAVE);
    await assert.rejects(a.repo.recuperarAnexos(), /preservados/);
    assert.equal(a.idb.dados.get('pendencias').size, 1);
    assert.equal(a.disco.get(CHAVE), original);
  }
});
