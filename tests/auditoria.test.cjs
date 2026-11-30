// Auditoria estática e CSV em ambiente isolado; não substitui navegador/Excel.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const paginas = [
  'index.html',
  'cadastro.html',
  'login.html',
  'minhas-ocorrencias.html',
  'nova-ocorrencia.html',
  'consultar.html',
  'mapa.html',
  'admin/login.html',
  'admin/dashboard.html',
  'admin/ocorrencia.html'
];
test('Auditoria 2.0: scripts compilam e recursos locais das dez páginas e nove folhas existem', () => {
  for (const nome of fs.readdirSync(path.join(raiz, 'js'))) {
    if (nome.endsWith('.js'))
      new vm.Script(fs.readFileSync(path.join(raiz, 'js', nome), 'utf8'), { filename: nome });
  }
  for (const pagina of paginas) {
    const texto = fs.readFileSync(path.join(raiz, pagina), 'utf8');
    for (const [, recurso] of texto.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(?:https?:|data:|#)/.test(recurso)) continue;
      const destino = path.resolve(raiz, path.dirname(pagina), recurso.split(/[?#]/)[0]);
      assert.ok(fs.existsSync(destino), pagina + ': recurso ausente ' + recurso);
    }
    const scripts = [...texto.matchAll(/<script[^>]+src="([^"]+)"/g)].map(item => item[1]);
    assert.ok(
      scripts.findIndex(s => s.endsWith('/storage.js')) <
        scripts.findIndex(s => s.endsWith('/app.js'))
    );
    for (const [dependencia, modulo] of [
      ['cidadaos-storage.js', 'cidadao-auth.js'],
      ['cidadao-auth.js', 'cidadao-ui.js'],
      ['acompanhamento.js', 'notificacoes-ui.js'],
      ['anexos.js', 'anexos-ui.js'],
      ['dashboard.js', 'admin.js']
    ]) {
      const indice = scripts.findIndex(s => s.endsWith('/' + dependencia));
      const consumidor = scripts.findIndex(s => s.endsWith('/' + modulo));
      if (consumidor >= 0 && !(modulo === 'admin.js' && pagina !== 'admin/dashboard.html'))
        assert.ok(indice >= 0 && indice < consumidor, pagina + ': ordem de scripts inválida');
    }
  }
  for (const nome of fs.readdirSync(path.join(raiz, 'css'))) {
    const css = fs.readFileSync(path.join(raiz, 'css', nome), 'utf8');
    assert.equal(
      (css.match(/{/g) || []).length,
      (css.match(/}/g) || []).length,
      nome + ': chaves desbalanceadas'
    );
    for (const [, recurso] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (/^(?:https?:|data:|#)/.test(recurso)) continue;
      assert.ok(fs.existsSync(path.resolve(raiz, 'css', recurso)), nome + ': recurso CSS ausente');
    }
  }
});
function lerCsv(texto) {
  const linhas = [],
    linha = [];
  let campo = '',
    aspas = false;
  for (let i = 1; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '"') {
      if (aspas && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else aspas = !aspas;
    } else if (ch === ';' && !aspas) {
      linha.push(campo);
      campo = '';
    } else if (ch === '\r' && texto[i + 1] === '\n' && !aspas) {
      linha.push(campo);
      linhas.push([...linha]);
      linha.length = 0;
      campo = '';
      i++;
    } else campo += ch;
  }
  assert.equal(aspas, false, 'CSV com aspas abertas');
  return linhas;
}
test('Auditoria 2.0: cores de texto e badges têm contraste mínimo nos fundos definidos', () => {
  const tema = fs.readFileSync(path.join(raiz, 'css/landing.css'), 'utf8');
  const estilo = fs.readFileSync(path.join(raiz, 'css/style.css'), 'utf8');
  const cor = nome => new RegExp('--' + nome + ': (#[a-f0-9]{6})', 'i').exec(tema)[1];
  function luz(hex) {
    const canais = hex
      .slice(1)
      .match(/../g)
      .map(c => parseInt(c, 16) / 255)
      .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return canais[0] * 0.2126 + canais[1] * 0.7152 + canais[2] * 0.0722;
  }
  const contraste = (a, b) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
  for (const nome of ['ink', 'muted', 'primary', 'dark'])
    assert.ok(contraste(cor(nome), cor('paper')) >= 4.5, nome);
  for (const [, foreground] of estilo.matchAll(/--marker-color: (#[a-f0-9]{6})/gi))
    assert.ok(contraste(foreground, cor('white')) >= 4.5, foreground);
});
test('Auditoria 2.0: CSV é lido de volta com oito colunas, BOM e textos especiais preservados', () => {
  const contexto = { window: {} };
  for (const nome of ['storage', 'dashboard'])
    vm.runInNewContext(fs.readFileSync(path.join(raiz, 'js', nome + '.js'), 'utf8'), contexto);
  const textos = [
    'tipo;com;separador',
    'Texto "entre aspas"',
    'linha\r\nnova',
    'ação; iluminação',
    '=HYPERLINK("x")',
    '\t=1',
    '   @SOMA(1)'
  ];
  const registros = textos.map((tipo, indice) => ({
    protocolo: 'OC-2026-' + indice,
    tipo,
    gravidade: 'Alta',
    status: 'Recebida',
    dataCriacao: '2026-11-16T12:00:00Z',
    dataAtualizacao: '2026-11-16T13:00:00Z',
    latitude: -28.67,
    longitude: -49.36,
    descricao: 'DADO_PRIVADO',
    resposta: 'OUTRO_PRIVADO'
  }));
  const csv = contexto.window.SGODashboard.exportarCsv(registros);
  assert.deepEqual([...Buffer.from(csv).subarray(0, 3)], [239, 187, 191]);
  const linhas = lerCsv(csv);
  assert.equal(linhas.length, registros.length + 1);
  assert.ok(linhas.every(linha => linha.length === 8));
  textos.forEach((texto, indice) =>
    assert.equal(linhas[indice + 1][1], indice >= 4 ? "'" + texto : texto)
  );
  assert.equal(linhas[1][6], '-28,67');
  assert.ok(!csv.includes('DADO_PRIVADO') && !csv.includes('OUTRO_PRIVADO'));
});
