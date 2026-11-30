// Integração dos scripts reais com DOM, eventos Leaflet e localStorage simulados.
// Não testa renderização nem requisições de rede do navegador.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { criarIndexedDB, criarLocks, imagem: arquivoFoto, File } = require('./helpers/anexos.cjs');
const raiz = path.join(__dirname, '..');
const fontes = Object.fromEntries(
  [
    'storage',
    'mapa',
    'ocorrencias',
    'consulta',
    'mapa-geral',
    'app',
    'admin',
    'dashboard',
    'cidadaos-storage',
    'cidadao-auth',
    'acompanhamento',
    'anexos',
    'anexos-ui',
    'anexos-recuperacao',
    'minhas-ocorrencias'
  ].map(nome => [nome, fs.readFileSync(path.join(raiz, `js/${nome}.js`), 'utf8')])
);

class Elemento {
  constructor(id = '') {
    this.id = id;
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.focado = false;
    this.listeners = {};
    this.attributes = {};
    this.children = [];
    const classes = new Set();
    this.classList = {
      add: classe => classes.add(classe),
      remove: classe => classes.delete(classe),
      toggle: (classe, ativo) => (ativo ? classes.add(classe) : classes.delete(classe)),
      contains: classe => classes.has(classe)
    };
  }
  addEventListener(evento, callback) {
    (this.listeners[evento] ||= []).push(callback);
  }
  async disparar(evento, dados = {}) {
    for (const callback of this.listeners[evento] || [])
      await callback({ target: this, preventDefault() {}, ...dados });
  }
  setAttribute(nome, valor) {
    this.attributes[nome] = valor;
  }
  getAttribute(nome) {
    return this.attributes[nome];
  }
  removeAttribute(nome) {
    delete this.attributes[nome];
    if (nome === 'src') this.src = '';
  }
  get isConnected() {
    return Boolean(this.id || this.parentNode?.isConnected);
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  appendChild(filho) {
    filho.parentNode = this;
    this.children.push(filho);
  }
  click() {
    this.clicado = true;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  replaceChildren(...filhos) {
    this.children.forEach(filho => {
      filho.parentNode = null;
    });
    this.children = filhos;
    filhos.forEach(filho => {
      filho.parentNode = this;
    });
    this.value = '';
  }
  removeChild(item) {
    this.children.splice(this.children.indexOf(item), 1);
    item.parentNode = null;
    return item;
  }
  insertBefore(item, referencia) {
    if (this.children.includes(item)) this.removeChild(item);
    item.parentNode = this;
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

function ponto(lat, lng) {
  return {
    lat,
    lng,
    wrap() {
      return ponto(this.lat, ((((this.lng + 180) % 360) + 360) % 360) - 180);
    }
  };
}

function ambiente({
  disco = new Map(),
  leaflet = true,
  locks,
  indexedDB,
  falhasFotos = {},
  clipboard,
  estadoDisco = { falhar: false },
  pagina = 'nova-ocorrencia.html',
  navegacao = false,
  sessao = new Map(),
  estadoSessao = { falhar: false },
  busca = '',
  relogio = { agora: '2026-11-10T12:00:00.000Z' }
} = {}) {
  const html = fs.readFileSync(path.join(raiz, pagina), 'utf8');
  const elementos = Object.fromEntries(
    [...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, new Elemento(id)])
  );
  for (const tag of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
    elementos[tag[1]].hidden = /\bhidden\b/.test(tag[0]);
    elementos[tag[1]].disabled = /\bdisabled\b/.test(tag[0]);
    elementos[tag[1]].maxLength = Number(/maxlength="(\d+)"/.exec(tag[0])?.[1] || -1);
  }
  if (elementos['form-ocorrencia'])
    elementos['form-ocorrencia'].reset = () => {
      ['tipo', 'gravidade', 'descricao', 'latitude', 'longitude'].forEach(id => {
        elementos[id].value = '';
      });
    };
  const header = new Elemento('header');
  const menu = new Elemento('menu');
  const nav = new Elemento('nav');
  header.querySelector = seletor => (seletor === '.menu-toggle' ? menu : nav);
  const footer = new Elemento('footer');
  const erroStorage = new Elemento('storage-error');
  const principal = new Elemento('main');
  const downloads = [];
  const revogados = [];
  const indicadores = [...html.matchAll(/data-stat="([^"]+)"/g)].map(([, nome]) =>
    Object.assign(new Elemento(), { dataset: { stat: nome } })
  );
  const document = {
    body: {
      appendChild: filho => principal.appendChild(filho),
      dataset: {
        root: pagina.startsWith('admin/') ? '..' : '.',
        page: /data-page="([^"]+)"/.exec(html)[1],
        admin: /data-admin="([^"]+)"/.exec(html)?.[1],
        conta: /data-conta="([^"]+)"/.exec(html)?.[1]
      }
    },
    getElementById: id => elementos[id] || null,
    createElementNS: (ns, tag) => Object.assign(new Elemento(), { tagName: tag }),
    createElement: tag => Object.assign(new Elemento(), { tagName: tag }),
    querySelector: seletor =>
      ({
        main: principal,
        '[data-header]': header,
        '[data-footer]': footer,
        '[data-storage-error]': erroStorage
      })[seletor],
    querySelectorAll: seletor => (seletor === '[data-stat]' ? indicadores : [])
  };
  const mapa = {
    eventos: {},
    marcadores: [],
    removidos: [],
    redimensionamentos: 0,
    setView(centro, zoom) {
      this.centro = Array.isArray(centro) ? ponto(...centro) : centro;
      this.zoom = zoom;
      return this;
    },
    fitBounds(limites, opcoes) {
      this.limites = limites;
      this.opcoesEnquadramento = opcoes;
    },
    on(nome, callback) {
      this.eventos[nome] = callback;
      return this;
    },
    getCenter() {
      return this.centro;
    },
    removeLayer(marcador) {
      this.removidos.push(marcador);
    },
    invalidateSize() {
      this.redimensionamentos++;
    }
  };
  const camada = {
    eventos: {},
    on(nome, callback) {
      this.eventos[nome] = callback;
      return this;
    },
    addTo() {
      return this;
    }
  };
  const L = {
    map(elemento, opcoes) {
      mapa.elemento = elemento;
      mapa.opcoes = opcoes;
      return mapa;
    },
    control: {
      zoom() {
        return { addTo() {} };
      }
    },
    tileLayer(url, opcoes) {
      camada.url = url;
      camada.opcoes = opcoes;
      return camada;
    },
    divIcon: opcoes => opcoes,
    featureGroup() {
      return {
        addTo() {
          return this;
        },
        clearLayers() {
          mapa.marcadores = [];
        },
        getBounds() {
          return mapa.marcadores.map(marcador => marcador.local);
        }
      };
    },
    marker(local, opcoes) {
      const marcador = {
        local: Array.isArray(local) ? ponto(...local) : local,
        opcoes,
        addTo() {
          mapa.marcadores.push(this);
          return this;
        },
        bindPopup(conteudo) {
          this.popup = conteudo;
          return this;
        },
        getLatLng() {
          return this.local;
        },
        openPopup() {
          this.popupAberto = true;
          return this;
        },
        fire(evento) {
          if (evento === 'click' && this.popup) this.openPopup();
        },
        setLatLng(novo) {
          this.local = novo;
          return this;
        }
      };
      return marcador;
    }
  };
  const localStorage = {
    getItem: chave => (disco.has(chave) ? disco.get(chave) : null),
    setItem(chave, valor) {
      if (estadoDisco.falhar) throw new Error('QuotaExceededError');
      disco.set(chave, valor);
    }
  };
  class DataTeste extends Date {
    constructor(...args) {
      super(...(args.length ? args : [relogio.agora]));
    }
  }
  const redirecionamentos = [];
  const sessionStorage = {
    getItem(chave) {
      if (estadoSessao.falhar) throw new Error('SecurityError');
      return sessao.get(chave) ?? null;
    },
    setItem(chave, valor) {
      if (estadoSessao.falhar) throw new Error('SecurityError');
      sessao.set(chave, valor);
    },
    removeItem(chave) {
      if (estadoSessao.falhar) throw new Error('SecurityError');
      sessao.delete(chave);
    }
  };
  const eventosJanela = new Elemento('window');
  const media = new Elemento('media-query');
  const contexto = vm.createContext({
    document,
    URLSearchParams,
    Event,
    Blob,
    Image: class {
      constructor() {
        this.naturalWidth = 10;
        this.naturalHeight = 10;
      }
      async decode() {
        if (falhasFotos.espera) await falhasFotos.espera;
        if (falhasFotos.decode) throw new Error('EncodingError');
      }
      removeAttribute() {}
    },
    URL: {
      createObjectURL(blob) {
        downloads.push(blob);
        return downloads.length === 1 ? 'blob:teste' : `blob:teste-${downloads.length}`;
      },
      revokeObjectURL(url) {
        revogados.push(url);
      }
    },
    TextEncoder,
    Date: DataTeste,
    window: {
      crypto: webcrypto,
      indexedDB,
      L: leaflet ? L : undefined,
      localStorage,
      sessionStorage,
      navigator: { locks, clipboard },
      location: { search: busca, replace: destino => redirecionamentos.push(destino) },
      addEventListener: eventosJanela.addEventListener.bind(eventosJanela),
      dispatchEvent(evento) {
        for (const fn of eventosJanela.listeners[evento.type] || []) fn(evento);
        return true;
      },
      matchMedia: () => media,
      setTimeout: fn => fn()
    }
  });
  const scripts = [
    'storage',
    ...(navegacao ? ['app'] : []),
    ...(!pagina.startsWith('admin/') ? ['cidadaos-storage', 'cidadao-auth'] : []),
    'mapa'
  ];
  if (html.includes('/js/anexos.js')) scripts.push('anexos', 'anexos-ui');
  const especifico = {
    'nova-ocorrencia.html': 'ocorrencias',
    'consultar.html': 'consulta',
    'mapa.html': 'mapa-geral',
    'minhas-ocorrencias.html': 'minhas-ocorrencias'
  }[pagina];
  if (html.includes('/js/acompanhamento.js')) scripts.push('acompanhamento');
  if (especifico) scripts.push(especifico);
  if (pagina === 'admin/dashboard.html') scripts.push('dashboard');
  if (pagina.startsWith('admin/')) scripts.push('admin');
  if (html.includes('/js/anexos-recuperacao.js')) scripts.push('anexos-recuperacao');
  for (const nome of scripts) vm.runInContext(fontes[nome], contexto, { filename: `${nome}.js` });
  const api = contexto.window.SGO;
  return {
    elementos,
    mapa,
    camada,
    api,
    dashboard: contexto.window.SGODashboard,
    auth: contexto.window.SGOCidadaoAuth,
    anexos: contexto.window.SGOAnexos,
    disco,
    estadoDisco,
    eventosJanela,
    header,
    menu,
    nav,
    footer,
    media,
    sessao,
    estadoSessao,
    redirecionamentos,
    relogio,
    indicadores,
    principal,
    downloads,
    revogados,
    pronto: () => new Promise(resolve => setImmediate(resolve)),
    async pesquisar(protocolo) {
      elementos.protocolo.value = protocolo;
      await elementos['form-consulta'].disparar('submit');
    },
    carregarMapa() {
      camada.eventos.tileload();
      camada.eventos.load();
    },
    clicar(lat = -28.6773, lng = -49.369) {
      mapa.eventos.click({ latlng: ponto(lat, lng) });
    },
    preencher() {
      elementos.tipo.value = 'Buraco na via';
      elementos.gravidade.value = 'Alta';
      elementos.descricao.value = '  Buraco grande próximo ao cruzamento.  ';
    },
    enviar: () => elementos['form-ocorrencia'].disparar('submit')
  };
}

test('inicializa mapa, camada OSM com atribuição e opções de classificação', () => {
  const a = ambiente();
  assert.equal(a.mapa.elemento.id, 'mapa-cadastro');
  assert.equal(a.mapa.zoom, 14);
  assert.equal(a.camada.url, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.match(a.camada.opcoes.attribution, /openstreetmap.org\/copyright/);
  assert.equal(a.elementos.tipo.children.length, 7);
  assert.equal(a.elementos.gravidade.children.length, 4);
  assert.equal(a.mapa.marcadores.length, 0);
  a.carregarMapa();
  assert.match(a.elementos['mapa-aviso'].textContent, /Mapa carregado/);
});

test('sem localização não salva e indica o campo obrigatório', async () => {
  const a = ambiente();
  a.preencher();
  await a.enviar();
  assert.equal(a.disco.size, 0);
  assert.equal(a.elementos['localizacao-erro'].hidden, false);
  assert.equal(a.elementos['mapa-cadastro'].focado, true);
  assert.equal(a.elementos['cadastro-sucesso'].hidden, true);
});

test('não seleciona um mapa sem imagens; avisa sobre falha de rede', async () => {
  const a = ambiente();
  a.camada.eventos.tileerror();
  a.clicar();
  a.preencher();
  await a.enviar();
  assert.equal(a.mapa.marcadores.length, 0);
  assert.equal(a.disco.size, 0);
  assert.match(a.elementos['mapa-aviso'].textContent, /conexão/);
  a.camada.eventos.loading();
  a.carregarMapa();
  assert.equal(a.elementos['mapa-aviso'].classList.contains('is-error'), false);
});

test('novo clique reposiciona o mesmo marcador e atualiza coordenadas', () => {
  const a = ambiente();
  a.carregarMapa();
  a.clicar(-28.67, -49.36);
  a.clicar(-28.68, -49.37);
  assert.equal(a.mapa.marcadores.length, 1);
  assert.equal(a.mapa.marcadores[0].local.lat, -28.68);
  assert.equal(a.elementos['latitude-texto'].textContent, '-28.680000');
  assert.equal(a.elementos['longitude-texto'].textContent, '-49.370000');
  assert.equal(Number(a.elementos.latitude.value), -28.68);
  assert.ok(Math.abs(Number(a.elementos.longitude.value) + 49.37) < 1e-10);
});

test('teclado permite selecionar o centro sem interceptar controles internos', async () => {
  const a = ambiente();
  a.carregarMapa();
  await a.elementos['mapa-cadastro'].disparar('keydown', { key: 'Enter', target: {} });
  assert.equal(a.mapa.marcadores.length, 0);
  await a.elementos['mapa-cadastro'].disparar('keydown', { key: 'Enter' });
  assert.equal(a.mapa.marcadores.length, 1);
  assert.equal(a.elementos['latitude-texto'].textContent, '-28.677300');
});

test('valida tipo, gravidade, descrição vazia e tamanho máximo antes de salvar', async () => {
  const a = ambiente();
  a.carregarMapa();
  a.clicar();
  a.elementos.descricao.value = '   ';
  await a.enviar();
  for (const id of ['tipo', 'gravidade', 'descricao'])
    assert.equal(a.elementos[`${id}-erro`].hidden, false);
  assert.equal(a.disco.size, 0);
  a.preencher();
  a.elementos.descricao.value = 'x'.repeat(5001);
  await a.enviar();
  assert.match(a.elementos['descricao-erro'].textContent, /5000/);
  a.preencher();
  a.elementos.tipo.value = 'Tipo inexistente';
  await a.enviar();
  assert.equal(a.elementos['tipo-erro'].hidden, false);
  assert.equal(a.disco.size, 0);
});

test('fluxo de cadastro persiste protocolo, coordenadas finais, status e datas após recarga', async t => {
  const a = ambiente();
  a.carregarMapa();
  a.preencher();
  a.clicar(-28.67, -49.36);
  a.clicar(-28.68, -49.37);
  await a.enviar();
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  assert.equal(a.elementos['form-ocorrencia'].hidden, true);
  assert.equal(a.elementos['cadastro-sucesso'].focado, true);
  const protocolo = a.elementos['protocolo-gerado'].textContent;
  assert.equal(protocolo, 'OC-2026-0009');
  const recarregado = ambiente({ disco: a.disco });
  const salvo = await recarregado.api.repositorio.buscarPorProtocolo(protocolo);
  assert.equal((await recarregado.api.repositorio.listar()).length, 9);
  assert.equal(salvo.tipo, 'Buraco na via');
  assert.equal(salvo.gravidade, 'Alta');
  assert.equal(salvo.descricao, 'Buraco grande próximo ao cruzamento.');
  assert.equal(salvo.latitude, -28.68);
  assert.ok(Math.abs(salvo.longitude + 49.37) < 1e-10);
  assert.equal(salvo.status, 'Recebida');
  assert.equal(salvo.resposta, '');
  assert.equal(salvo.dataCriacao, '2026-11-10T12:00:00.000Z');
  assert.equal(salvo.dataAtualizacao, salvo.dataCriacao);
  t.diagnostic(`Protocolo gerado no fluxo simulado e recuperado após recarga: ${protocolo}`);
});

test('envio duplo grava uma vez e novo cadastro exige nova localização', async () => {
  const a = ambiente();
  a.carregarMapa();
  a.preencher();
  a.clicar();
  await Promise.all([a.enviar(), a.enviar()]);
  assert.equal((await a.api.repositorio.listar()).length, 9);
  await a.enviar();
  assert.equal((await a.api.repositorio.listar()).length, 9);
  await a.elementos['nova-ocorrencia'].disparar('click');
  assert.equal(a.elementos.descricao.value, '');
  assert.equal(a.elementos.latitude.value, '');
  assert.equal(a.mapa.removidos.length, 1);
  assert.equal(a.mapa.redimensionamentos, 1);
  a.preencher();
  await a.enviar();
  assert.equal((await a.api.repositorio.listar()).length, 9);
  a.clicar();
  await a.enviar();
  assert.equal(a.elementos['protocolo-gerado'].textContent, 'OC-2026-0010');
  assert.equal((await a.api.repositorio.listar()).length, 10);
});

test('falha ao salvar mantém os campos e permite tentar novamente sem falso sucesso', async () => {
  const a = ambiente();
  await a.api.repositorio.inicializar();
  a.estadoDisco.falhar = true;
  a.carregarMapa();
  a.preencher();
  a.clicar();
  await a.enviar();
  assert.equal(a.elementos['cadastro-sucesso'].hidden, true);
  assert.equal(a.elementos['form-ocorrencia'].hidden, false);
  assert.equal(a.elementos.cadastrar.disabled, false);
  assert.match(a.elementos['cadastro-erro'].textContent, /Não foi possível salvar/);
  assert.match(a.elementos.descricao.value, /Buraco grande/);
  assert.equal((await a.api.repositorio.listar()).length, 8);
  a.estadoDisco.falhar = false;
  await a.enviar();
  assert.equal(a.elementos['protocolo-gerado'].textContent, 'OC-2026-0009');
});

test('Leaflet indisponível apresenta erro e impede o cadastro', async () => {
  const a = ambiente({ leaflet: false });
  assert.equal(a.elementos.cadastrar.disabled, true);
  assert.match(a.elementos['mapa-aviso'].textContent, /Não foi possível carregar o Leaflet/);
  a.preencher();
  await a.enviar();
  assert.equal(a.disco.size, 0);
});

test('duas abas usando Web Locks não repetem protocolo nem sobrescrevem registros', async () => {
  let fila = Promise.resolve();
  const locks = {
    request(chave, executar) {
      const resultado = fila.then(executar);
      fila = resultado.catch(() => {});
      return resultado;
    }
  };
  const disco = new Map();
  const a = ambiente({ disco, locks });
  const b = ambiente({ disco, locks });
  for (const tela of [a, b]) {
    tela.carregarMapa();
    tela.preencher();
    tela.clicar();
  }
  await Promise.all([a.enviar(), b.enviar()]);
  const registros = await a.api.repositorio.listar();
  assert.equal(registros.length, 10);
  assert.equal(new Set(registros.map(item => item.protocolo)).size, 10);
  assert.notEqual(
    a.elementos['protocolo-gerado'].textContent,
    b.elementos['protocolo-gerado'].textContent
  );
});

function textoPopup(elemento) {
  return [elemento.textContent, ...elemento.children.map(textoPopup)].filter(Boolean).join(' ');
}

test('Etapa 3: cadastro → consulta normalizada → mapa com popups → recarga', async t => {
  const cadastro = ambiente({ navegacao: true });
  await cadastro.pronto();
  cadastro.carregarMapa();
  cadastro.preencher();
  cadastro.clicar(-28.69, -49.38);
  await cadastro.enviar();
  const protocolo = cadastro.elementos['protocolo-gerado'].textContent;
  const salvo = await cadastro.api.repositorio.buscarPorProtocolo(protocolo);
  const consulta = ambiente({ disco: cadastro.disco, pagina: 'consultar.html', navegacao: true });
  await consulta.pesquisar(`  ${protocolo.toLowerCase().replaceAll('-', ' - ')}  `);
  assert.equal(consulta.elementos['consulta-resultado'].hidden, false);
  for (const campo of [
    'protocolo',
    'tipo',
    'gravidade',
    'descricao',
    'status',
    'latitude',
    'longitude'
  ]) {
    assert.equal(consulta.elementos[`resultado-${campo}`].textContent, String(salvo[campo]));
  }
  for (const campo of ['dataCriacao', 'dataAtualizacao']) {
    assert.equal(consulta.elementos[`resultado-${campo}`].attributes.datetime, salvo[campo]);
    assert.ok(consulta.elementos[`resultado-${campo}`].textContent.length > 10);
  }
  assert.equal(
    consulta.elementos['resultado-resposta'].textContent,
    'Ainda não há retorno do órgão responsável.'
  );
  await consulta.pesquisar('OC-2026-9999');
  assert.equal(consulta.elementos['consulta-mensagem'].textContent, 'Ocorrência não encontrada.');
  assert.equal(consulta.elementos['consulta-resultado'].hidden, true);

  const geral = ambiente({ disco: cadastro.disco, pagina: 'mapa.html', navegacao: true });
  await geral.pronto();
  geral.carregarMapa();
  assert.equal(geral.mapa.marcadores.length, 9);
  assert.equal(geral.mapa.limites.length, 9);
  assert.equal(geral.mapa.opcoesEnquadramento.maxZoom, 16);
  assert.equal(geral.elementos['mapa-contagem'].textContent, '9 ocorrências registradas');
  const registros = await geral.api.repositorio.listar();
  geral.mapa.marcadores.forEach((marcador, indice) => {
    marcador.fire('click');
    assert.equal(marcador.popupAberto, true);
    const conteudo = textoPopup(marcador.popup);
    for (const campo of ['protocolo', 'tipo', 'gravidade', 'status'])
      assert.ok(conteudo.includes(registros[indice][campo]));
    assert.ok(!conteudo.includes(registros[indice].descricao));
    if (registros[indice].resposta) assert.ok(!conteudo.includes(registros[indice].resposta));
    assert.equal(marcador.local.lat, registros[indice].latitude);
    assert.equal(marcador.local.lng, registros[indice].longitude);
  });
  assert.equal(
    new Set(geral.mapa.marcadores.map(marcador => marcador.opcoes.icon.className)).size,
    5
  );
  const novaConsulta = ambiente({ disco: cadastro.disco, pagina: 'consultar.html' });
  await novaConsulta.pesquisar(protocolo);
  assert.equal(novaConsulta.elementos['resultado-protocolo'].textContent, protocolo);
  const novoMapa = ambiente({ disco: cadastro.disco, pagina: 'mapa.html' });
  await novoMapa.pronto();
  assert.equal(novoMapa.mapa.marcadores.length, 9);
  assert.equal(cadastro.disco.size, 1);
  t.diagnostic(`Integração e recarga simuladas: ${protocolo}; 9 marcadores; armazenamento único.`);
});

test('consulta informa entrada vazia, exibe resposta existente e esconde resultados ao editar', async () => {
  const a = ambiente({ pagina: 'consultar.html' });
  await a.pesquisar('  \t ');
  assert.equal(a.elementos.protocolo.attributes['aria-invalid'], 'true');
  assert.match(a.elementos['consulta-mensagem'].textContent, /Informe/);
  assert.equal(a.disco.size, 0);
  await a.pesquisar('oc-2026-0002');
  assert.equal(
    a.elementos['resultado-resposta'].textContent,
    'Solicitação encaminhada para avaliação da equipe.'
  );
  await a.elementos.protocolo.disparar('input');
  assert.equal(a.elementos['consulta-resultado'].hidden, true);
  assert.equal(a.elementos['consulta-mensagem'].hidden, true);
});

test('consulta renderiza descrição e resposta como texto, sem HTML executável', async () => {
  const a = ambiente({ pagina: 'consultar.html' });
  await a.api.repositorio.inicializar();
  const base = JSON.parse(a.disco.get(a.api.CHAVE));
  base.ocorrencias[0].descricao = '<img src=x onerror=alert(1)>\nDescrição completa.';
  base.ocorrencias[0].resposta = '<script>alert(1)</script>';
  a.disco.set(a.api.CHAVE, JSON.stringify(base));
  await a.pesquisar(base.ocorrencias[0].protocolo);
  assert.equal(a.elementos['resultado-descricao'].textContent, base.ocorrencias[0].descricao);
  assert.equal(a.elementos['resultado-resposta'].textContent, base.ocorrencias[0].resposta);
  assert.equal(a.elementos['resultado-descricao'].innerHTML, undefined);
});

test('mapa vazio mantém a base vazia, mensagem e mapa funcional', async () => {
  const disco = new Map([['sgo:ocorrencias:v1', JSON.stringify({ versao: 1, ocorrencias: [] })]]);
  const a = ambiente({ disco, pagina: 'mapa.html' });
  await a.pronto();
  assert.equal(a.mapa.marcadores.length, 0);
  assert.equal(a.mapa.zoom, 14);
  assert.equal(a.elementos['mapa-mensagem'].hidden, false);
  assert.match(a.elementos['mapa-mensagem'].textContent, /Nenhuma ocorrência cadastrada/);
  assert.equal(a.elementos['ocorrencia-no-mapa'].disabled, true);
  assert.equal(a.elementos['enquadrar-ocorrencias'].disabled, true);
  assert.equal(JSON.parse(disco.get(a.api.CHAVE)).ocorrencias.length, 0);
});

test('lista permite abrir todos os popups de ocorrências no mesmo ponto', async () => {
  const a = ambiente({ pagina: 'mapa.html' });
  await a.pronto();
  const base = JSON.parse(a.disco.get(a.api.CHAVE));
  base.ocorrencias.forEach(item => {
    item.latitude = -28.67;
    item.longitude = -49.36;
  });
  a.disco.set(a.api.CHAVE, JSON.stringify(base));
  await a.eventosJanela.disparar('storage', { key: a.api.CHAVE });
  assert.equal(a.elementos['ocorrencia-no-mapa'].children.length, 9);
  for (const item of base.ocorrencias) {
    a.elementos['ocorrencia-no-mapa'].value = item.id;
    await a.elementos['ocorrencia-no-mapa'].disparar('change');
  }
  assert.ok(a.mapa.marcadores.every(marcador => marcador.popupAberto));
  assert.equal(a.mapa.zoom, 16);
});

test('dados corrompidos geram mensagens sem manter resultado ou marcadores antigos', async () => {
  const consulta = ambiente({ pagina: 'consultar.html' });
  await consulta.pesquisar('OC-2026-0001');
  const mapa = ambiente({ disco: consulta.disco, pagina: 'mapa.html' });
  await mapa.pronto();
  consulta.disco.set(consulta.api.CHAVE, '{invalido');
  await consulta.pesquisar('OC-2026-0001');
  await mapa.eventosJanela.disparar('storage', { key: consulta.api.CHAVE });
  assert.equal(consulta.elementos['consulta-resultado'].hidden, true);
  assert.match(consulta.elementos['consulta-mensagem'].textContent, /preservados/);
  assert.equal(mapa.mapa.marcadores.length, 0);
  assert.equal(mapa.elementos['mapa-mensagem'].classList.contains('is-error'), true);
  assert.equal(consulta.disco.get(consulta.api.CHAVE), '{invalido');
});

test('mapa mostra falha de biblioteca e falha de tiles sem erro JavaScript', async () => {
  const ausente = ambiente({ pagina: 'mapa.html', leaflet: false });
  assert.match(ausente.elementos['mapa-aviso'].textContent, /Leaflet/);
  assert.equal(ausente.elementos['ocorrencia-no-mapa'].disabled, true);
  const a = ambiente({ pagina: 'mapa.html' });
  await a.pronto();
  a.camada.eventos.tileerror();
  assert.equal(a.elementos['mapa-aviso'].classList.contains('is-error'), true);
  assert.equal(a.mapa.marcadores.length, 8);
});

test('menu possui links válidos e mantém abertura, Escape e breakpoint responsivos', async () => {
  for (const pagina of [
    'index.html',
    'nova-ocorrencia.html',
    'consultar.html',
    'mapa.html',
    'cadastro.html',
    'login.html',
    'minhas-ocorrencias.html',
    'admin/login.html'
  ]) {
    const a = ambiente({ pagina, navegacao: true });
    await a.pronto();
    for (const [, destino] of a.header.innerHTML.matchAll(/href="([^"]+)"/g)) {
      assert.ok(
        fs.existsSync(path.resolve(raiz, path.dirname(pagina), destino)),
        `${pagina}: ${destino}`
      );
    }
    // O cadastro é acessado pelo login; não há um item de menu para essa página.
    if (pagina === 'cadastro.html') assert.doesNotMatch(a.header.innerHTML, /aria-current="page"/);
    else assert.match(a.header.innerHTML, /aria-current="page"/);
    await a.menu.disparar('click');
    assert.equal(a.menu.getAttribute('aria-expanded'), 'true');
    assert.equal(a.nav.classList.contains('is-open'), true);
    await a.header.disparar('keydown', { key: 'Escape' });
    assert.equal(a.menu.getAttribute('aria-expanded'), 'false');
    assert.equal(a.menu.focado, true);
    await a.menu.disparar('click');
    await a.media.disparar('change');
    assert.equal(a.nav.classList.contains('is-open'), false);
  }
});

const sessaoAdmin = () => new Map([['sgo:adminLogado', 'true']]);

test('login valida credenciais, persiste somente a flag e redireciona', async () => {
  const a = ambiente({ pagina: 'admin/login.html' });
  a.elementos['admin-usuario'].value = 'admin';
  a.elementos['admin-senha'].value = 'errada';
  await a.elementos['admin-login'].disparar('submit');
  assert.equal(a.sessao.size, 0);
  assert.equal(a.redirecionamentos.length, 0);
  assert.match(a.elementos['admin-mensagem'].textContent, /incorretos/);
  a.elementos['admin-senha'].value = 'admin123';
  await a.elementos['admin-login'].disparar('submit');
  assert.deepEqual([...a.sessao], [['sgo:adminLogado', 'true']]);
  assert.equal(a.redirecionamentos.at(-1), 'dashboard.html');
  assert.equal(a.elementos['admin-senha'].value, '');
  const recarga = ambiente({ pagina: 'admin/login.html', sessao: a.sessao });
  assert.equal(recarga.redirecionamentos.at(-1), 'dashboard.html');
});

test('dashboard e edição exigem sessão válida, inclusive ao voltar após logout', async () => {
  for (const pagina of ['admin/dashboard.html', 'admin/ocorrencia.html']) {
    const a = ambiente({ pagina });
    assert.equal(a.redirecionamentos.at(-1), 'login.html');
    assert.equal(a.elementos['admin-conteudo'].hidden, true);
    const invalida = ambiente({ pagina, sessao: new Map([['sgo:adminLogado', 'false']]) });
    assert.equal(invalida.redirecionamentos.at(-1), 'login.html');
    const logado = ambiente({ pagina, sessao: sessaoAdmin(), busca: '?id=demo-2026-1' });
    await logado.pronto();
    assert.equal(logado.elementos['admin-conteudo'].hidden, false);
    await logado.elementos['admin-sair'].disparar('click');
    assert.equal(logado.sessao.size, 0);
    assert.equal(logado.redirecionamentos.at(-1), 'login.html');
    await logado.eventosJanela.disparar('pageshow', { persisted: true });
    assert.equal(logado.elementos['admin-conteudo'].hidden, true);
  }
});

test('sessionStorage bloqueado mostra mensagem sem liberar páginas protegidas', async () => {
  const login = ambiente({ pagina: 'admin/login.html', estadoSessao: { falhar: true } });
  login.elementos['admin-usuario'].value = 'admin';
  login.elementos['admin-senha'].value = 'admin123';
  await login.elementos['admin-login'].disparar('submit');
  assert.equal(login.redirecionamentos.length, 0);
  assert.match(login.elementos['admin-mensagem'].textContent, /sessão/);
  const painel = ambiente({ pagina: 'admin/dashboard.html', estadoSessao: { falhar: true } });
  assert.equal(painel.elementos['admin-conteudo'].hidden, true);
  assert.match(painel.elementos['admin-mensagem'].textContent, /bloqueou/);
});

test('dashboard calcula seis indicadores, tabela e filtros independentes e combinados', async () => {
  const a = ambiente({ pagina: 'admin/dashboard.html', sessao: sessaoAdmin() });
  await a.pronto();
  for (const [id, valor] of Object.entries({
    total: 8,
    recebidas: 2,
    analise: 1,
    andamento: 2,
    resolvidas: 2,
    canceladas: 1
  })) {
    assert.equal(a.elementos[`admin-${id}`].textContent, String(valor));
  }
  const linhas = () => a.elementos['admin-linhas'].children;
  assert.equal(linhas().length, 8);
  for (const linha of linhas()) {
    assert.equal(linha.children.length, 6);
    const link = linha.children[5].children[0];
    assert.match(link.href, /^ocorrencia.html\?id=/);
  }
  for (const [id, valor, quantidade] of [
    ['status', 'Recebida', 2],
    ['tipo', 'Iluminação pública', 2],
    ['gravidade', 'Urgente', 1]
  ]) {
    await a.elementos['limpar-filtros'].disparar('click');
    a.elementos[`filtro-${id}`].value = valor;
    await a.elementos[`filtro-${id}`].disparar('change');
    assert.equal(linhas().length, quantidade);
  }
  await a.elementos['limpar-filtros'].disparar('click');
  a.elementos['filtro-status'].value = 'Recebida';
  a.elementos['filtro-tipo'].value = 'Buraco na via';
  a.elementos['filtro-gravidade'].value = 'Alta';
  a.elementos['filtro-busca'].value = ' oc - 2026 - 0001 ';
  await a.elementos['filtro-busca'].disparar('input');
  assert.equal(linhas().length, 1);
  assert.equal(linhas()[0].children[0].textContent, 'OC-2026-0001');
  assert.equal(a.elementos['admin-total'].textContent, '8');
  a.elementos['filtro-status'].value = 'Resolvida';
  await a.elementos['filtro-status'].disparar('change');
  assert.equal(linhas().length, 0);
  assert.equal(a.elementos['admin-vazio'].hidden, false);
  await a.elementos['limpar-filtros'].disparar('click');
  a.elementos['filtro-busca'].value = 'luminaria apagada';
  await a.elementos['filtro-busca'].disparar('input');
  assert.equal(linhas().length, 1);
});

test('V1.0: cenário final solicitado, do início ao cadastro, edição, consulta e mapa', async t => {
  const relogio = { agora: '2026-11-10T12:00:00.000Z' };
  const inicio = ambiente({ pagina: 'index.html', navegacao: true });
  await inicio.pronto();
  assert.equal(inicio.indicadores.find(item => item.dataset.stat === 'total').textContent, '8');
  const copias = [];
  const cadastro = ambiente({
    relogio,
    disco: inicio.disco,
    clipboard: { writeText: async texto => copias.push(texto) }
  });
  cadastro.carregarMapa();
  cadastro.preencher();
  cadastro.clicar();
  cadastro.elementos.descricao.value = 'Buraco de grande porte próximo ao cruzamento.';
  await cadastro.enviar();
  const protocolo = cadastro.elementos['protocolo-gerado'].textContent;
  await cadastro.elementos['copiar-protocolo'].disparar('click');
  assert.deepEqual(copias, [protocolo]);
  assert.equal(cadastro.elementos['copia-mensagem'].textContent, 'Protocolo copiado.');
  const disco = cadastro.disco;
  const original = await cadastro.api.repositorio.buscarPorProtocolo(protocolo);
  const login = ambiente({ pagina: 'admin/login.html', disco });
  login.elementos['admin-usuario'].value = 'admin';
  login.elementos['admin-senha'].value = 'admin123';
  await login.elementos['admin-login'].disparar('submit');
  const sessao = login.sessao;
  const painel = ambiente({ pagina: 'admin/dashboard.html', disco, sessao });
  await painel.pronto();
  assert.equal(painel.elementos['admin-recebidas'].textContent, '3');
  painel.elementos['filtro-busca'].value = protocolo;
  await painel.elementos['filtro-busca'].disparar('input');
  const href = painel.elementos['admin-linhas'].children[0].children[5].children[0].href;
  const edicao = ambiente({
    pagina: 'admin/ocorrencia.html',
    disco,
    sessao,
    busca: href.slice(href.indexOf('?')),
    relogio
  });
  await edicao.pronto();
  assert.equal(edicao.elementos['admin-protocolo'].textContent, protocolo);
  assert.equal(edicao.mapa.marcadores.length, 1);
  const consultaAberta = ambiente({ pagina: 'consultar.html', disco });
  await consultaAberta.pesquisar(protocolo);
  relogio.agora = '2026-11-10T13:00:00.000Z';
  edicao.elementos['editar-status'].value = 'Em andamento';
  edicao.elementos['editar-resposta'].value =
    'A equipe responsável foi acionada para vistoria no local.';
  await edicao.elementos['editar-resposta'].disparar('input');
  await edicao.elementos['admin-edicao'].disparar('submit');
  assert.match(edicao.elementos['edicao-mensagem'].textContent, /salvas com sucesso/);
  const salvo = await edicao.api.repositorio.buscarPorId(original.id);
  assert.equal(salvo.status, 'Em andamento');
  assert.equal(salvo.resposta, 'A equipe responsável foi acionada para vistoria no local.');
  assert.equal(salvo.dataAtualizacao, relogio.agora);
  assert.equal(salvo.dataCriacao, original.dataCriacao);
  for (const campo of [
    'id',
    'protocolo',
    'tipo',
    'gravidade',
    'descricao',
    'latitude',
    'longitude'
  ])
    assert.equal(salvo[campo], original[campo]);
  await painel.eventosJanela.disparar('storage', { key: painel.api.CHAVE });
  assert.equal(painel.elementos['admin-recebidas'].textContent, '2');
  assert.equal(painel.elementos['admin-andamento'].textContent, '3');
  await consultaAberta.eventosJanela.disparar('storage', { key: painel.api.CHAVE });
  assert.equal(consultaAberta.elementos['resultado-status'].textContent, 'Em andamento');
  assert.equal(consultaAberta.elementos['resultado-resposta'].textContent, salvo.resposta);
  const recargaAdmin = ambiente({
    pagina: 'admin/ocorrencia.html',
    disco,
    sessao,
    busca: `?id=${encodeURIComponent(original.id)}`
  });
  await recargaAdmin.pronto();
  assert.equal(recargaAdmin.elementos['editar-resposta'].value, salvo.resposta);
  await edicao.elementos['admin-sair'].disparar('click');
  assert.equal(sessao.size, 0);
  const publico = ambiente({ pagina: 'consultar.html', disco });
  await publico.pesquisar(protocolo);
  assert.equal(publico.elementos['resultado-protocolo'].textContent, protocolo);
  assert.equal(publico.elementos['resultado-tipo'].textContent, 'Buraco na via');
  assert.equal(publico.elementos['resultado-gravidade'].textContent, 'Alta');
  assert.equal(
    publico.elementos['resultado-descricao'].textContent,
    'Buraco de grande porte próximo ao cruzamento.'
  );
  assert.equal(publico.elementos['resultado-status'].textContent, 'Em andamento');
  assert.equal(publico.elementos['resultado-resposta'].textContent, salvo.resposta);
  assert.equal(disco.size, 1);
  const mapa = ambiente({ pagina: 'mapa.html', disco });
  await mapa.pronto();
  const marcador = mapa.mapa.marcadores.find(item => textoPopup(item.popup).includes(protocolo));
  assert.ok(marcador);
  marcador.fire('click');
  assert.equal(marcador.popupAberto, true);
  assert.match(textoPopup(marcador.popup), /Em andamento/);
  assert.equal(mapa.mapa.marcadores.length, 9);
  t.diagnostic(
    `V1.0 simulada: ${protocolo}, descrição e resposta exatas; Recebidas 3→2, Em andamento 2→3; 9 marcadores após recarga.`
  );
});

test('edição trata id ausente ou inexistente sem liberar formulário', async () => {
  for (const busca of ['', '?id=nao-existe']) {
    const a = ambiente({ pagina: 'admin/ocorrencia.html', sessao: sessaoAdmin(), busca });
    await a.pronto();
    assert.equal(a.elementos['admin-detalhes'].hidden, true);
    assert.equal(a.elementos['admin-mensagem'].hidden, false);
  }
});

test('edição valida status e resposta, preserva dados na falha e funciona sem mapa', async () => {
  const a = ambiente({
    pagina: 'admin/ocorrencia.html',
    sessao: sessaoAdmin(),
    busca: '?id=demo-2026-1',
    leaflet: false
  });
  await a.pronto();
  assert.equal(a.elementos['admin-detalhes'].hidden, false);
  assert.match(a.elementos['admin-mapa-aviso'].textContent, /Mapa indisponível/);
  const antes = a.disco.get(a.api.CHAVE);
  a.elementos['editar-status'].value = 'Inválido';
  await a.elementos['admin-edicao'].disparar('submit');
  assert.equal(a.disco.get(a.api.CHAVE), antes);
  a.elementos['editar-status'].value = 'Resolvida';
  a.elementos['editar-resposta'].value = 'x'.repeat(5001);
  await a.elementos['admin-edicao'].disparar('submit');
  assert.equal(a.disco.get(a.api.CHAVE), antes);
  a.elementos['editar-resposta'].value = 'Manutenção concluída.';
  a.estadoDisco.falhar = true;
  await a.elementos['admin-edicao'].disparar('submit');
  assert.equal(a.disco.get(a.api.CHAVE), antes);
  assert.equal(a.elementos['editar-resposta'].value, 'Manutenção concluída.');
  assert.equal(a.elementos['admin-campos'].disabled, false);
  assert.match(a.elementos['edicao-mensagem'].textContent, /Não foi possível salvar/);
  a.estadoDisco.falhar = false;
  await a.elementos['admin-edicao'].disparar('submit');
  assert.equal((await a.api.repositorio.buscarPorId('demo-2026-1')).status, 'Resolvida');
});

test('edição impede salvar após perda de sessão e detecta versão desatualizada', async () => {
  const a = ambiente({
    pagina: 'admin/ocorrencia.html',
    sessao: sessaoAdmin(),
    busca: '?id=demo-2026-1'
  });
  await a.pronto();
  await a.api.repositorio.atualizar('demo-2026-1', {
    status: 'Resolvida',
    resposta: 'Resposta de outra aba.'
  });
  a.elementos['editar-resposta'].value = 'Resposta local';
  await a.elementos['admin-edicao'].disparar('submit');
  assert.match(a.elementos['edicao-mensagem'].textContent, /mudou em outra página/);
  assert.equal(
    (await a.api.repositorio.buscarPorId('demo-2026-1')).resposta,
    'Resposta de outra aba.'
  );
  a.sessao.clear();
  await a.elementos['admin-edicao'].disparar('submit');
  assert.equal(a.redirecionamentos.at(-1), 'login.html');
  assert.equal(a.elementos['admin-conteudo'].hidden, true);
});

test('dashboard distingue base vazia de base corrompida', async () => {
  const disco = new Map([['sgo:ocorrencias:v1', JSON.stringify({ versao: 1, ocorrencias: [] })]]);
  const a = ambiente({ pagina: 'admin/dashboard.html', sessao: sessaoAdmin(), disco });
  await a.pronto();
  assert.equal(a.elementos['admin-total'].textContent, '0');
  assert.equal(a.elementos['admin-vazio'].textContent, 'Nenhuma ocorrência cadastrada.');
  disco.set(a.api.CHAVE, '{invalido');
  await a.eventosJanela.disparar('storage', { key: a.api.CHAVE });
  assert.equal(a.elementos['admin-total'].textContent, '—');
  assert.equal(a.elementos['admin-linhas'].children.length, 0);
  assert.match(a.elementos['admin-mensagem'].textContent, /preservados/);
});

test('cópia bloqueada oferece instrução manual e não perde o protocolo salvo', async () => {
  for (const clipboard of [
    undefined,
    {
      writeText: async () => {
        throw new Error('NotAllowedError');
      }
    }
  ]) {
    const a = ambiente({ clipboard });
    a.carregarMapa();
    a.preencher();
    a.clicar();
    await a.enviar();
    await a.elementos['copiar-protocolo'].disparar('click');
    assert.match(a.elementos['copia-mensagem'].textContent, /Selecione o protocolo/);
    assert.equal(a.elementos['protocolo-gerado'].textContent, 'OC-2026-0009');
    assert.equal((await a.api.repositorio.listar()).length, 9);
    await a.elementos['nova-ocorrencia'].disparar('click');
    assert.equal(a.elementos['copia-mensagem'].hidden, true);
  }
});

test('seleção bloqueia novas posições durante carregamento ou falha de tiles', () => {
  const a = ambiente();
  a.carregarMapa();
  a.clicar(-28.67, -49.36);
  a.camada.eventos.loading();
  a.clicar(-28.7, -49.4);
  assert.equal(a.elementos['latitude-texto'].textContent, '-28.670000');
  a.camada.eventos.tileload();
  a.camada.eventos.tileerror();
  a.clicar(-28.7, -49.4);
  assert.equal(a.elementos['latitude-texto'].textContent, '-28.670000');
  a.camada.eventos.loading();
  a.carregarMapa();
  a.clicar(-28.7, -49.4);
  assert.equal(a.elementos['latitude-texto'].textContent, '-28.700000');
  assert.equal(a.mapa.marcadores.length, 1);
});

test('mapa com um único registro limita zoom; coordenada corrompida mostra erro sem exceção', async () => {
  const a = ambiente();
  const registros = await a.api.repositorio.inicializar();
  a.disco.set(a.api.CHAVE, JSON.stringify({ versao: 1, ocorrencias: [registros[0]] }));
  const mapa = ambiente({ pagina: 'mapa.html', disco: a.disco });
  await mapa.pronto();
  assert.equal(mapa.mapa.marcadores.length, 1);
  assert.equal(mapa.mapa.opcoesEnquadramento.maxZoom, 16);
  const corrompido = JSON.parse(a.disco.get(a.api.CHAVE));
  corrompido.ocorrencias[0].latitude = 'inválida';
  a.disco.set(a.api.CHAVE, JSON.stringify(corrompido));
  await mapa.eventosJanela.disparar('storage', { key: a.api.CHAVE });
  assert.match(mapa.elementos['mapa-mensagem'].textContent, /inválidos/);
  assert.equal(mapa.mapa.marcadores.length, 0);
  assert.equal(JSON.parse(a.disco.get(a.api.CHAVE)).ocorrencias[0].latitude, 'inválida');
});

test('resposta vazia é aceita e os cinco status aparecem corretamente na consulta', async () => {
  const a = ambiente({
    pagina: 'admin/ocorrencia.html',
    sessao: sessaoAdmin(),
    busca: '?id=demo-2026-2'
  });
  await a.pronto();
  const quantidade = (await a.api.repositorio.listar()).length;
  for (const status of a.api.STATUS) {
    a.elementos['editar-status'].value = status;
    a.elementos['editar-resposta'].value = '   ';
    await a.elementos['admin-edicao'].disparar('submit');
    assert.match(a.elementos['edicao-mensagem'].textContent, /salvas com sucesso/);
    const consulta = ambiente({ pagina: 'consultar.html', disco: a.disco });
    await consulta.pesquisar('OC-2026-0002');
    assert.equal(consulta.elementos['resultado-status'].textContent, status);
    assert.equal(consulta.elementos['resultado-status'].attributes['data-status'], status);
    assert.equal(
      consulta.elementos['resultado-resposta'].textContent,
      'Ainda não há retorno do órgão responsável.'
    );
    assert.equal((await a.api.repositorio.listar()).length, quantidade);
  }
});

test('consulta vazia durante busca pendente reabilita botão e descarta resposta antiga', async () => {
  let liberar;
  const locks = {
    request(chave, operacao) {
      return new Promise(resolve => {
        liberar = () => resolve(operacao());
      });
    }
  };
  const a = ambiente({ pagina: 'consultar.html', locks });
  const pendente = a.pesquisar('OC-2026-0001');
  assert.equal(a.elementos.consultar.disabled, true);
  await a.pesquisar('');
  assert.equal(a.elementos.consultar.disabled, false);
  liberar();
  await pendente;
  assert.equal(a.elementos['consulta-resultado'].hidden, true);
  assert.match(a.elementos['consulta-mensagem'].textContent, /Informe/);
});

test('sessão cidadã não concede administração e logout administrativo preserva a sessão cidadã', async () => {
  const chaveCidada = 'sgo:cidadaoSessao:v1';
  const valorCidadao = JSON.stringify({ cidadaoId: 'a'.repeat(32) });
  for (const pagina of ['admin/dashboard.html', 'admin/ocorrencia.html']) {
    const a = ambiente({ pagina, sessao: new Map([[chaveCidada, valorCidadao]]) });
    assert.equal(a.redirecionamentos.at(-1), 'login.html');
    assert.equal(a.elementos['admin-conteudo'].hidden, true);
  }
  const sessao = new Map([[chaveCidada, valorCidadao]]);
  const login = ambiente({ pagina: 'admin/login.html', sessao });
  login.elementos['admin-usuario'].value = 'admin';
  login.elementos['admin-senha'].value = 'admin123';
  await login.elementos['admin-login'].disparar('submit');
  assert.equal(sessao.get('sgo:adminLogado'), 'true');
  const painel = ambiente({ pagina: 'admin/dashboard.html', sessao });
  await painel.pronto();
  await painel.elementos['admin-sair'].disparar('click');
  assert.equal(sessao.has('sgo:adminLogado'), false);
  assert.equal(sessao.get(chaveCidada), valorCidadao);
});

test('Etapa 1.5: formulário autenticado → painel → edição administrativa → consulta e mapa, sem perder legado', async t => {
  const a = ambiente();
  await a.api.repositorio.inicializar();
  const legado = JSON.stringify(await a.api.repositorio.listar());
  const pessoa = await a.auth.cadastrar({
    nome: 'Cidadão Teste',
    email: 'pessoal@exemplo.com',
    senha: 'Senha teste 123',
    confirmacao: 'Senha teste 123'
  });
  await a.auth.entrar({ email: 'pessoal@exemplo.com', senha: 'Senha teste 123' });
  a.carregarMapa();
  a.clicar();
  a.preencher();
  await a.enviar();
  const protocolo = a.elementos['protocolo-gerado'].textContent;
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  const registro = await a.api.repositorio.buscarPorProtocolo(protocolo);
  assert.equal(registro.usuarioId, pessoa.id);
  const painel = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await painel.pronto();
  assert.equal(painel.elementos['painel-total'].textContent, '1');
  assert.equal(
    painel.elementos['painel-lista'].children[0].children[0].children[0].textContent,
    protocolo
  );
  const login = ambiente({ pagina: 'admin/login.html', disco: a.disco, sessao: a.sessao });
  login.elementos['admin-usuario'].value = 'admin';
  login.elementos['admin-senha'].value = 'admin123';
  await login.elementos['admin-login'].disparar('submit');
  const edicao = ambiente({
    pagina: 'admin/ocorrencia.html',
    disco: a.disco,
    sessao: a.sessao,
    busca: `?id=${registro.id}`
  });
  await edicao.pronto();
  edicao.elementos['editar-status'].value = 'Em andamento';
  edicao.elementos['editar-resposta'].value = 'Equipe a caminho para vistoria.';
  await edicao.elementos['admin-edicao'].disparar('submit');
  await painel.eventosJanela.disparar('storage', { key: a.api.CHAVE });
  assert.equal(painel.elementos['painel-andamento'].textContent, '1');
  assert.equal(
    painel.elementos['painel-lista'].children[0].children[0].children[1].textContent,
    'Em andamento'
  );
  const consulta = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    sessao: a.sessao,
    busca: `?protocolo=${encodeURIComponent(protocolo)}`
  });
  await consulta.pronto();
  assert.equal(
    consulta.elementos['resultado-resposta'].textContent,
    'Equipe a caminho para vistoria.'
  );
  assert.equal(consulta.elementos['resultado-status'].textContent, 'Em andamento');
  assert.equal(consulta.elementos['resultado-latitude'].textContent, String(registro.latitude));
  assert.equal((await a.api.repositorio.buscarPorId(registro.id)).usuarioId, pessoa.id);
  a.auth.sair();
  const visitante = ambiente({ disco: a.disco, sessao: a.sessao });
  visitante.carregarMapa();
  visitante.clicar();
  visitante.preencher();
  await visitante.enviar();
  const protocoloVisitante = visitante.elementos['protocolo-gerado'].textContent;
  assert.equal(
    (await visitante.api.repositorio.buscarPorProtocolo(protocoloVisitante)).usuarioId,
    null
  );
  const consultaVisitante = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    busca: `?protocolo=${protocoloVisitante}`
  });
  await consultaVisitante.pronto();
  assert.equal(consultaVisitante.elementos['consulta-resultado'].hidden, false);
  const dashboard = ambiente({ pagina: 'admin/dashboard.html', disco: a.disco, sessao: a.sessao });
  await dashboard.pronto();
  assert.equal(dashboard.elementos['admin-total'].textContent, '10');
  const mapa = ambiente({ pagina: 'mapa.html', disco: a.disco });
  await mapa.pronto();
  assert.equal(mapa.mapa.marcadores.length, 10);
  assert.equal(JSON.stringify((await a.api.repositorio.listar()).slice(0, 8)), legado);
  t.diagnostic(
    `Etapa 1.5 simulada: ${protocolo} vinculado à conta e atualizado; ${protocoloVisitante} anônimo; 10 registros no dashboard e no mapa.`
  );
});

test('consulta por link aceita normalização e trata protocolo ausente, longo ou inexistente', async () => {
  const a = ambiente();
  await a.api.repositorio.inicializar();
  const valido = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    busca: '?protocolo=oc%20-%202026%20-%200001'
  });
  await valido.pronto();
  assert.equal(valido.elementos['resultado-protocolo'].textContent, 'OC-2026-0001');
  const longo = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    busca: `?protocolo=${'a'.repeat(101)}`
  });
  await longo.pronto();
  assert.equal(longo.elementos['consulta-resultado'].hidden, true);
  assert.match(longo.elementos['consulta-mensagem'].textContent, /inválido/);
  const vazio = ambiente({ pagina: 'consultar.html', disco: a.disco, busca: '?protocolo=' });
  await vazio.pronto();
  assert.equal(vazio.elementos['consulta-resultado'].hidden, true);
  assert.match(vazio.elementos['consulta-mensagem'].textContent, /Informe/);
  const inexistente = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    busca: '?protocolo=OC-2026-9999'
  });
  await inexistente.pronto();
  assert.equal(
    inexistente.elementos['consulta-mensagem'].textContent,
    'Ocorrência não encontrada.'
  );
});

test('revisão: base parcialmente inválida mantém consulta, mapa e dashboard, com aviso e exportação administrativa', async () => {
  const a = ambiente();
  const itens = await a.api.repositorio.listar();
  const base = JSON.parse(a.disco.get(a.api.CHAVE));
  base.ocorrencias[0].latitude = 'inválida';
  const bruto = JSON.stringify(base);
  a.disco.set(a.api.CHAVE, bruto);
  a.disco.set('sgo:cidadaos:v1', '{"dadoPrivado":"NÃO EXPORTAR"}');
  const consulta = ambiente({ pagina: 'consultar.html', disco: a.disco, navegacao: true });
  await consulta.pronto();
  await consulta.pesquisar(itens[1].protocolo);
  assert.equal(consulta.elementos['consulta-resultado'].hidden, false);
  const avisoPublico = consulta.principal.children[0];
  assert.match(avisoPublico.children[0].textContent, /parciais/);
  assert.equal(avisoPublico.children[1].hidden, true);
  assert.equal(avisoPublico.children[2].hidden, false);
  assert.ok(!textoPopup(avisoPublico).includes('NÃO EXPORTAR'));
  assert.ok(!textoPopup(avisoPublico).includes(itens[0].descricao));
  const mapa = ambiente({ pagina: 'mapa.html', disco: a.disco, navegacao: true });
  await mapa.pronto();
  assert.equal(mapa.mapa.marcadores.length, 7);
  const admin = ambiente({
    pagina: 'admin/dashboard.html',
    disco: a.disco,
    sessao: sessaoAdmin(),
    navegacao: true
  });
  await admin.pronto();
  assert.equal(admin.elementos['admin-total'].textContent, '7');
  const avisoAdmin = admin.principal.children[0];
  const botao = avisoAdmin.children[1];
  assert.equal(botao.hidden, false);
  await botao.disparar('click');
  assert.equal(admin.downloads.length, 1);
  assert.equal(JSON.parse(await admin.downloads[0].text()).conteudoBruto, bruto);
  assert.equal(admin.revogados[0], 'blob:teste');
  assert.equal(avisoAdmin.children.length, 3);
  assert.equal(botao.disabled, false);
  admin.sessao.delete('sgo:adminLogado');
  await botao.disparar('click');
  assert.equal(admin.downloads.length, 1);
  assert.match(avisoAdmin.children[0].textContent, /Não foi possível exportar/);
  assert.equal(a.disco.get(a.api.CHAVE), bruto);
  a.disco.set(a.api.CHAVE, JSON.stringify({ versao: 1, ocorrencias: itens }));
  await consulta.eventosJanela.disparar('storage', { key: a.api.CHAVE });
  assert.equal(avisoPublico.hidden, true);
});

test('revisão: exportação pela interface funciona com JSON ilegível e não aparece em base saudável', async () => {
  const saudavel = ambiente({
    pagina: 'admin/dashboard.html',
    sessao: sessaoAdmin(),
    navegacao: true
  });
  await saudavel.pronto();
  assert.equal(saudavel.principal.children.length, 0);
  saudavel.disco.set(saudavel.api.CHAVE, '  {quebrado\r\n');
  await saudavel.eventosJanela.disparar('storage', { key: saudavel.api.CHAVE });
  const aviso = saudavel.principal.children[0];
  assert.equal(aviso.hidden, false);
  await aviso.children[1].disparar('click');
  assert.equal(JSON.parse(await saudavel.downloads[0].text()).conteudoBruto, '  {quebrado\r\n');
  assert.equal(saudavel.disco.get(saudavel.api.CHAVE), '  {quebrado\r\n');
});

test('revisão: mapas de cadastro, geral e administração encerram aviso e preservam falhas entre ciclos', async () => {
  for (const pagina of ['nova-ocorrencia.html', 'mapa.html', 'admin/ocorrencia.html']) {
    for (let recarga = 0; recarga < 2; recarga++) {
      const a = ambiente({ pagina, sessao: sessaoAdmin(), busca: '?id=demo-2026-1' });
      await a.pronto();
      const aviso = a.elementos[pagina.startsWith('admin/') ? 'admin-mapa-aviso' : 'mapa-aviso'];
      const quantidade = a.mapa.marcadores.length;
      a.camada.eventos.loading();
      assert.match(aviso.textContent, /Carregando/);
      a.camada.eventos.tileload();
      assert.match(aviso.textContent, /Carregando/);
      a.camada.eventos.load();
      assert.match(aviso.textContent, /Mapa carregado/);
      // Novo lote de tiles, como após zoom ou deslocamento.
      a.camada.eventos.loading();
      a.camada.eventos.tileload();
      a.camada.eventos.tileerror();
      a.camada.eventos.load();
      assert.equal(aviso.classList.contains('is-error'), true);
      assert.match(aviso.textContent, /conexão/);
      a.camada.eventos.loading();
      a.camada.eventos.tileerror();
      a.camada.eventos.load();
      assert.equal(aviso.classList.contains('is-error'), true);
      a.camada.eventos.loading();
      a.carregarMapa();
      assert.equal(aviso.classList.contains('is-error'), false);
      assert.match(aviso.textContent, /Mapa carregado/);
      assert.equal(a.mapa.marcadores.length, quantidade);
      if (pagina === 'nova-ocorrencia.html') {
        a.clicar(-28.68, -49.37);
        a.clicar(-28.69, -49.38);
        assert.equal(a.mapa.marcadores.length, 1);
        assert.equal(a.elementos['latitude-texto'].textContent, '-28.690000');
      } else {
        a.mapa.marcadores[0].fire('click');
        assert.equal(a.mapa.marcadores[0].popupAberto, true);
      }
    }
  }
});

async function selecionarFotos(a, arquivos) {
  a.elementos.fotografias.files = arquivos;
  await a.elementos.fotografias.disparar('change');
}
async function aguardarFotos(a) {
  for (let i = 0; i < 15; i++) await a.pronto();
}
async function prepararRecuperacao() {
  const idb = criarIndexedDB();
  const locks = criarLocks();
  const a = ambiente({
    pagina: 'admin/dashboard.html',
    sessao: sessaoAdmin(),
    indexedDB: idb,
    locks
  });
  await a.pronto();
  const lote = await a.anexos.preparar(
    { id: 'interrompida', dataCriacao: new Date().toISOString() },
    [arquivoFoto('<foto-pendente>.png')]
  );
  return { a, idb, locks, lote };
}

test('pós-2.1 UI: aviso de pendência orienta recuperação e permite novo envio com fotos sem duplicação', async () => {
  const { a, idb, locks, lote } = await prepararRecuperacao();
  const cadastro = ambiente({ disco: a.disco, indexedDB: idb, locks });
  await aguardarFotos(cadastro);
  assert.match(cadastro.elementos['fotos-mensagem'].textContent, /não impede um novo envio/);
  assert.equal(cadastro.elementos['fotos-recuperacao'].hidden, false);
  cadastro.carregarMapa();
  cadastro.clicar();
  cadastro.preencher();
  await selecionarFotos(cadastro, [arquivoFoto('nova.png')]);
  await Promise.all([cadastro.enviar(), cadastro.enviar()]);
  assert.equal(cadastro.elementos['cadastro-sucesso'].hidden, false);
  assert.equal((await cadastro.api.repositorio.listar()).length, 9);
  const novo = await cadastro.api.repositorio.buscarPorProtocolo(
    cadastro.elementos['protocolo-gerado'].textContent
  );
  assert.equal((await cadastro.anexos.listar(novo))[0].nomeArquivo, 'nova.png');
  assert.ok(idb.dados.get('fotografias').has(lote.anexosIds[0]));
});

test('pós-2.1 UI: recuperação lista apenas metadados pendentes, copia e descarta só após confirmação individual', async () => {
  const { a, idb, lote } = await prepararRecuperacao();
  const vinculado = await a.api.repositorio.criar(
    { tipo: 'Lixo', gravidade: 'Baixa', descricao: 'Preservar', latitude: -28, longitude: -49 },
    [arquivoFoto('vinculada.png')]
  );
  const original = a.disco.get(a.api.CHAVE);
  await a.elementos['fotos-verificar'].disparar('click');
  const itens = a.elementos['recuperacao-lista'].children;
  assert.equal(itens.length, 1);
  assert.equal(itens[0].children[0].textContent, '<foto-pendente>.png');
  const [copia, descarte] = itens[0].children[2].children;
  const antes = a.downloads.length;
  await copia.disparar('click');
  assert.ok(a.downloads.length > antes);
  assert.equal(a.revogados.length, a.downloads.length);
  assert.match(a.elementos['recuperacao-mensagem'].textContent, /original permanece preservado/);
  assert.equal(idb.dados.get('fotografias').size, 2);
  await descarte.disparar('click');
  assert.equal(a.elementos['recuperacao-confirmacao'].open, true);
  assert.match(a.elementos['recuperacao-arquivo'].textContent, new RegExp(lote.anexosIds[0]));
  await a.elementos['recuperacao-cancelar'].disparar('click');
  assert.equal(a.elementos['recuperacao-confirmacao'].open, false);
  assert.equal(idb.dados.get('fotografias').size, 2);
  await descarte.disparar('click');
  await a.elementos['recuperacao-confirmacao'].disparar('cancel');
  assert.equal(idb.dados.get('fotografias').size, 2);
  await descarte.disparar('click');
  await a.elementos['recuperacao-descartar'].disparar('click');
  assert.equal(a.elementos['recuperacao-lista'].children.length, 0);
  assert.equal(idb.dados.get('fotografias').has(lote.anexosIds[0]), false);
  assert.equal((await a.anexos.listar(vinculado)).length, 1);
  assert.equal(a.disco.get(a.api.CHAVE), original);
});

test('pós-2.1 UI: falha de associação mantém campos e fotos para repetir com sucesso uma única vez', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  a.carregarMapa();
  a.clicar();
  a.preencher();
  await selecionarFotos(a, [arquivoFoto('nova.png')]);
  const descricao = a.elementos.descricao.value;
  idb.estado.aoConcluir = (lojas, modo, banco) => {
    if (modo !== 'readwrite' || !lojas.includes('fotografias')) return;
    idb.estado.aoConcluir = null;
    banco.get('pendencias').clear();
  };
  await a.enviar();
  assert.match(a.elementos['cadastro-erro'].textContent, /confirmar a associação/);
  assert.equal(a.elementos['cadastro-sucesso'].hidden, true);
  assert.equal(a.elementos.descricao.value, descricao);
  assert.equal(a.elementos['fotos-previa'].children.length, 1);
  assert.equal((await a.api.repositorio.listar()).length, 8);
  await a.elementos['fotos-tentar'].disparar('click');
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  assert.equal((await a.api.repositorio.listar()).length, 9);
});

test('pós-2.1 UI: referência criada depois da listagem impede cópia e descarte pela confirmação antiga', async () => {
  const { a, idb, lote } = await prepararRecuperacao();
  await a.elementos['fotos-verificar'].disparar('click');
  const [copiar, descartar] = a.elementos['recuperacao-lista'].children[0].children[2].children;
  await descartar.disparar('click');
  const base = JSON.parse(a.disco.get(a.api.CHAVE));
  base.ocorrencias[0].anexosIds = lote.anexosIds;
  a.disco.set(a.api.CHAVE, JSON.stringify(base));
  const antes = a.downloads.length;
  await copiar.disparar('click');
  assert.equal(a.downloads.length, antes);
  await a.elementos['recuperacao-descartar'].disparar('click');
  assert.match(a.elementos['recuperacao-mensagem'].textContent, /vinculada/);
  assert.ok(idb.dados.get('fotografias').has(lote.anexosIds[0]));
});

test('pós-2.1 UI: falta de sessão impede recuperação e logout fecha confirmação e limpa metadados', async () => {
  const { a, idb, locks } = await prepararRecuperacao();
  const semSessao = ambiente({
    pagina: 'admin/dashboard.html',
    disco: a.disco,
    indexedDB: idb,
    locks
  });
  await semSessao.elementos['fotos-verificar'].disparar('click');
  assert.equal(semSessao.elementos['recuperacao-lista'].children.length, 0);
  assert.equal(semSessao.elementos['admin-conteudo'].hidden, true);
  await a.elementos['fotos-verificar'].disparar('click');
  await a.elementos['recuperacao-lista'].children[0].children[2].children[1].disparar('click');
  await a.elementos['admin-sair'].disparar('click');
  assert.equal(a.elementos['recuperacao-confirmacao'].open, false);
  assert.equal(a.elementos['recuperacao-lista'].children.length, 0);
  await a.elementos['recuperacao-descartar'].disparar('click');
  assert.equal(idb.dados.get('fotografias').size, 1);
});

test('pós-2.1 UI: falha de IndexedDB e base inválida orientam preservação sem descarte', async () => {
  const { a, idb } = await prepararRecuperacao();
  idb.estado.falharLeitura = true;
  await a.elementos['fotos-verificar'].disparar('click');
  assert.equal(a.elementos['recuperacao-mensagem'].classList.contains('is-error'), true);
  assert.match(a.elementos['recuperacao-mensagem'].textContent, /Nenhum arquivo foi descartado/);
  assert.equal(a.elementos['fotos-verificar'].disabled, false);
  idb.estado.falharLeitura = false;
  a.disco.set(a.api.CHAVE, '{inválido');
  await a.elementos['fotos-verificar'].disparar('click');
  assert.equal(a.elementos['recuperacao-lista'].children.length, 0);
  assert.equal(idb.dados.get('fotografias').size, 1);
});

test('pós-2.1 UI: descarte confirmado não é confundido com falha posterior de atualização da lista', async () => {
  const { a, idb, lote } = await prepararRecuperacao();
  await a.elementos['fotos-verificar'].disparar('click');
  await a.elementos['recuperacao-lista'].children[0].children[2].children[1].disparar('click');
  idb.estado.aoConcluir = (lojas, modo) => {
    if (modo === 'readwrite' && lojas.includes('fotografias')) idb.estado.falharLeitura = true;
  };
  await a.elementos['recuperacao-descartar'].disparar('click');
  assert.equal(idb.dados.get('fotografias').has(lote.anexosIds[0]), false);
  assert.match(
    a.elementos['recuperacao-mensagem'].textContent,
    /descarte.*foi confirmado.*lista não pôde ser atualizada/
  );
  assert.equal(a.elementos['recuperacao-mensagem'].classList.contains('is-error'), true);
  assert.equal(a.elementos['fotos-verificar'].disabled, false);
});

test('pós-2.1 UI: três rótulos visuais mostram 2.1 e versões de armazenamento permanecem v1', () => {
  for (const pagina of ['index.html', 'nova-ocorrencia.html', 'admin/login.html']) {
    const html = fs.readFileSync(path.join(raiz, pagina), 'utf8');
    assert.match(html, /Versão 2\.1/);
    assert.doesNotMatch(html, /Versão 1\.0/);
  }
  assert.match(fontes.storage, /sgo:ocorrencias:v1/);
  assert.match(fontes.anexos, /sgo:anexos:v1/);
});
const parteGaleria = (a, id, classe) =>
  a.elementos[id].children.find(el => el.className === classe);

test('Etapa 1.6: seleção, remoção e nova seleção salvam somente as três fotografias finais', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  await selecionarFotos(a, [
    arquivoFoto('um.png'),
    arquivoFoto('dois.png'),
    arquivoFoto('tres.png')
  ]);
  assert.equal(a.elementos['fotos-previa'].children.length, 3);
  assert.match(a.elementos['fotos-contagem'].textContent, /3 \/ 3/);
  assert.equal(idb.dados.get('fotografias')?.size || 0, 0);
  await a.elementos['fotos-previa'].children[1].children[2].disparar('click');
  assert.equal(a.elementos['adicionar-fotografias'].disabled, false);
  assert.match(a.elementos['fotos-contagem'].textContent, /2 \/ 3/);
  await selecionarFotos(a, [arquivoFoto('quatro.webp', 'image/webp')]);
  a.carregarMapa();
  a.clicar();
  a.preencher();
  await Promise.all([a.enviar(), a.enviar()]);
  const protocolo = a.elementos['protocolo-gerado'].textContent;
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  assert.match(a.elementos['fotos-recibo'].textContent, /3 fotografia/);
  const registro = await a.api.repositorio.buscarPorProtocolo(protocolo);
  assert.deepEqual(
    Array.from(await a.anexos.listar(registro), foto => foto.nomeArquivo),
    ['um.png', 'tres.png', 'quatro.webp']
  );
  assert.equal((await a.api.repositorio.listar()).length, 9);
  assert.equal(a.elementos['fotos-previa'].children.length, 0);
  assert.equal(a.revogados.length, a.downloads.length);
  const consulta = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    indexedDB: idb,
    busca: `?protocolo=${protocolo}`
  });
  await aguardarFotos(consulta);
  assert.equal(parteGaleria(consulta, 'resultado-fotos', 'photo-grid').children.length, 3);
  assert.equal(consulta.elementos['resultado-protocolo'].textContent, protocolo);
});

test('Etapa 1.6: validações mantêm fotos anteriores, rejeitam repetição e conteúdo inválido', async () => {
  const a = ambiente();
  const foto = arquivoFoto('valida.png');
  await selecionarFotos(a, [foto]);
  for (const invalida of [
    foto,
    arquivoFoto('animado.gif', 'image/gif'),
    new File(['<svg></svg>'], 'falsa.png', { type: 'image/png' }),
    new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.jpg', { type: 'image/jpeg' })
  ]) {
    await selecionarFotos(a, [invalida]);
    assert.equal(a.elementos['fotos-previa'].children.length, 1);
    assert.equal(a.elementos['fotos-mensagem'].classList.contains('is-error'), true);
  }
  await selecionarFotos(a, [arquivoFoto('b.png'), arquivoFoto('c.png'), arquivoFoto('d.png')]);
  assert.equal(a.elementos['fotos-previa'].children.length, 3);
  assert.match(a.elementos['fotos-mensagem'].textContent, /três/);
  const fotosAntes = a.elementos['fotos-previa'].children.map(el => el.children[1].textContent);
  await a.eventosJanela.disparar('pagehide');
  assert.equal(a.elementos['fotos-previa'].children.length, 0);
  assert.equal(a.revogados.length, a.downloads.length);
  await a.eventosJanela.disparar('pageshow', { persisted: true });
  assert.deepEqual(
    a.elementos['fotos-previa'].children.map(el => el.children[1].textContent),
    fotosAntes
  );
});

test('Etapa 1.6: formulário aguarda validação e oferece tentar, cancelar ou continuar sem fotos após erro', async () => {
  let liberar;
  const falhasFotos = {
    espera: new Promise(resolve => {
      liberar = resolve;
    })
  };
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks(), falhasFotos });
  a.carregarMapa();
  a.clicar();
  a.preencher();
  const selecao = selecionarFotos(a, [arquivoFoto()]);
  await a.enviar();
  assert.match(a.elementos['cadastro-erro'].textContent, /Aguarde/);
  liberar();
  await selecao;
  idb.estado.falharEscrita = 'QuotaExceededError';
  await a.enviar();
  assert.equal(a.elementos['fotos-decisao'].hidden, false);
  assert.match(a.elementos['cadastro-erro'].textContent, /espaço/);
  assert.equal(a.elementos['fotos-previa'].children.length, 1);
  assert.equal(a.elementos['cadastro-sucesso'].hidden, true);
  await a.elementos['fotos-cancelar'].disparar('click');
  assert.equal(a.elementos['fotos-decisao'].hidden, true);
  assert.equal(a.elementos['fotos-previa'].children.length, 1);
  assert.match(a.elementos['cadastro-erro'].textContent, /cancelado/);
  await a.enviar();
  await a.elementos['fotos-continuar'].disparar('click');
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  const salvo = await a.api.repositorio.buscarPorProtocolo(
    a.elementos['protocolo-gerado'].textContent
  );
  assert.equal(salvo.anexosIds, undefined);
  assert.equal((await a.api.repositorio.listar()).length, 9);
  await a.elementos['nova-ocorrencia'].disparar('click');
  await selecionarFotos(a, [arquivoFoto('nova.png')]);
  a.clicar();
  a.preencher();
  await a.enviar();
  idb.estado.falharEscrita = false;
  await a.elementos['fotos-tentar'].disparar('click');
  assert.equal(a.elementos['cadastro-sucesso'].hidden, false);
  assert.match(a.elementos['protocolo-gerado'].textContent, /-0010$/);
  assert.equal((await a.api.repositorio.listar()).length, 10);
});

test('Etapa 1.6: consulta amplia, fecha por Escape, devolve foco e libera URLs ao trocar de protocolo', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  const salvo = await a.api.repositorio.criar(
    { tipo: 'Lixo', gravidade: 'Baixa', descricao: 'Teste', latitude: -28, longitude: -49 },
    [arquivoFoto('<script>foto</script>.png')]
  );
  const c = ambiente({ pagina: 'consultar.html', indexedDB: idb, disco: a.disco });
  await c.pesquisar(salvo.protocolo);
  await aguardarFotos(c);
  const lista = parteGaleria(c, 'resultado-fotos', 'photo-grid');
  const abrir = lista.children[0].children[0];
  const dialogo = parteGaleria(c, 'resultado-fotos', 'photo-dialog');
  assert.equal(lista.children[0].children[1].textContent, '<script>foto</script>.png');
  await abrir.disparar('click');
  assert.equal(dialogo.open, true);
  assert.equal(dialogo.children[1].focado, true);
  assert.match(dialogo.children[3].textContent, new RegExp(salvo.protocolo));
  await dialogo.disparar('cancel');
  assert.equal(dialogo.open, false);
  assert.equal(abrir.focado, true);
  await abrir.disparar('click');
  await dialogo.children[1].disparar('click');
  assert.equal(dialogo.open, false);
  await c.pesquisar('OC-2026-0001');
  await aguardarFotos(c);
  assert.equal(c.elementos['resultado-fotos'].hidden, true);
  assert.equal(c.elementos['consulta-resultado'].hidden, false);
  assert.equal(c.revogados.length, c.downloads.length);
  await c.pesquisar(salvo.protocolo);
  await aguardarFotos(c);
  await c.eventosJanela.disparar('pagehide');
  assert.equal(c.elementos['resultado-fotos'].hidden, true);
  await c.eventosJanela.disparar('pageshow', { persisted: true });
  await aguardarFotos(c);
  assert.equal(parteGaleria(c, 'resultado-fotos', 'photo-grid').children.length, 1);
});

test('Etapa 1.6: galeria trata leitura indisponível e descarta resposta de protocolo antigo', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  const salvo = await a.api.repositorio.criar(
    { tipo: 'Lixo', gravidade: 'Baixa', descricao: 'Teste', latitude: -28, longitude: -49 },
    [arquivoFoto()]
  );
  idb.estado.falharLeitura = true;
  const c = ambiente({
    pagina: 'consultar.html',
    indexedDB: idb,
    disco: a.disco,
    busca: `?protocolo=${salvo.protocolo}`
  });
  await aguardarFotos(c);
  const secao = c.elementos['resultado-fotos'];
  const repetir = secao.children.find(el => el.tagName === 'button');
  assert.equal(repetir.hidden, false);
  assert.equal(c.elementos['consulta-resultado'].hidden, false);
  idb.estado.falharLeitura = false;
  await repetir.disparar('click');
  await aguardarFotos(c);
  assert.equal(parteGaleria(c, 'resultado-fotos', 'photo-grid').children.length, 1);
  await c.pesquisar(salvo.protocolo);
  await c.pesquisar('OC-2026-9999');
  await aguardarFotos(c);
  assert.equal(secao.hidden, true);
  assert.equal(parteGaleria(c, 'resultado-fotos', 'photo-grid').children.length, 0);
});

test('Etapa 1.6: fotos autenticadas chegam pelo painel e permanecem após atendimento administrativo', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  await a.auth.cadastrar({
    nome: 'Cidadão Foto',
    email: 'foto@exemplo.com',
    senha: 'Senha teste 123',
    confirmacao: 'Senha teste 123'
  });
  await a.auth.entrar({ email: 'foto@exemplo.com', senha: 'Senha teste 123' });
  await selecionarFotos(a, [arquivoFoto()]);
  a.carregarMapa();
  a.clicar();
  a.preencher();
  await a.enviar();
  const registro = await a.api.repositorio.buscarPorProtocolo(
    a.elementos['protocolo-gerado'].textContent
  );
  const painel = ambiente({ pagina: 'minhas-ocorrencias.html', disco: a.disco, sessao: a.sessao });
  await painel.pronto();
  const href = painel.elementos['painel-lista'].children[0].children[2].href;
  const consulta = ambiente({
    pagina: 'consultar.html',
    disco: a.disco,
    indexedDB: idb,
    busca: href.slice(href.indexOf('?'))
  });
  await aguardarFotos(consulta);
  assert.equal(parteGaleria(consulta, 'resultado-fotos', 'photo-grid').children.length, 1);
  const admin = ambiente({
    pagina: 'admin/ocorrencia.html',
    disco: a.disco,
    indexedDB: idb,
    sessao: sessaoAdmin(),
    busca: `?id=${registro.id}`
  });
  await aguardarFotos(admin);
  const lista = parteGaleria(admin, 'admin-fotos', 'photo-grid');
  let cartao = lista.children[0];
  admin.elementos['editar-resposta'].value = 'Rascunho não salvo';
  await admin.elementos['editar-resposta'].disparar('input');
  await admin.eventosJanela.disparar('pagehide');
  await admin.eventosJanela.disparar('pageshow', { persisted: true });
  await aguardarFotos(admin);
  assert.equal(admin.elementos['editar-resposta'].value, 'Rascunho não salvo');
  assert.equal(lista.children.length, 1);
  cartao = lista.children[0];
  admin.elementos['editar-status'].value = 'Em andamento';
  admin.elementos['editar-resposta'].value = 'Fotografia recebida; equipe acionada.';
  await admin.elementos['admin-edicao'].disparar('submit');
  assert.equal(lista.children[0], cartao);
  const historicoFoto = await a.api.repositorio.buscarPorId(registro.id);
  assert.equal(historicoFoto.historico.length, 1);
  assert.equal(admin.elementos['admin-historico'].children[1].children.length, 1);
  assert.equal((await a.anexos.listar(await a.api.repositorio.buscarPorId(registro.id))).length, 1);
  assert.equal((await a.api.repositorio.buscarPorId(registro.id)).usuarioId, registro.usuarioId);
  await cartao.children[0].disparar('click');
  const modal = parteGaleria(admin, 'admin-fotos', 'photo-dialog');
  assert.equal(modal.open, true);
  await admin.elementos['admin-sair'].disparar('click');
  assert.equal(modal.open, false);
  assert.equal(lista.children.length, 0);
  assert.equal(admin.revogados.length, admin.downloads.length);
});

async function dashboardTemporario(quantidade = 55) {
  const a = ambiente();
  const modelos = await a.api.repositorio.listar();
  const itens = Array.from({ length: quantidade }, (_, i) => ({
    ...modelos[i % modelos.length],
    id: 'temporario-' + i,
    protocolo: 'OC-2026-' + String(i + 1).padStart(4, '0'),
    dataCriacao: new Date(2026, 10, 1 + (i % 10), 12).toISOString(),
    dataAtualizacao: new Date(2026, 10, 10, 12).toISOString()
  }));
  a.disco.set(a.api.CHAVE, JSON.stringify({ versao: 1, ocorrencias: itens }));
  const painel = ambiente({
    pagina: 'admin/dashboard.html',
    disco: a.disco,
    sessao: sessaoAdmin()
  });
  await painel.pronto();
  return { painel, itens, original: a.disco.get(a.api.CHAVE) };
}

test('Etapa 1.8: gráficos, indicadores e destaques refletem toda a base e atualizam após atendimento', async () => {
  const { painel: p, itens, original } = await dashboardTemporario();
  const esperado = p.dashboard.analisar(itens, new Date('2026-11-10T12:00:00.000Z').getTime());
  assert.equal(p.elementos['admin-total'].textContent, '55');
  assert.equal(p.elementos['admin-prioridade'].textContent, String(esperado.prioridade));
  assert.equal(p.elementos['admin-aguardando'].textContent, String(esperado.aguardando));
  assert.equal(p.elementos['admin-antigas'].textContent, String(esperado.antigas));
  for (const [id, campo] of [
    ['status', 'status'],
    ['tipos', 'tipos'],
    ['gravidades', 'gravidades']
  ]) {
    const grafico = p.elementos['grafico-' + id];
    assert.equal(grafico.children[1].attributes['aria-hidden'], 'true');
    assert.equal(grafico.children[0].children.length, esperado[campo].length);
    assert.equal(grafico.children[1].children.length, esperado[campo].length);
    grafico.children[0].children.forEach((linha, i) => {
      assert.equal(linha.children[0].textContent, esperado[campo][i].rotulo);
      assert.equal(linha.children[1].textContent, String(esperado[campo][i].valor));
    });
  }
  p.elementos['admin-tamanho'].value = '50';
  await p.elementos['admin-tamanho'].disparar('change');
  const urgentes = p.elementos['admin-linhas'].children.filter(
    l => l.children[2].textContent === 'Urgente'
  );
  assert.ok(urgentes.length > 0);
  assert.equal(urgentes[0].children[2].children[0].textContent, 'Prioridade urgente');
  assert.ok(
    p.elementos['admin-linhas'].children.some(l =>
      l.children[3].children.some(el => /Pendente há/.test(el.textContent))
    )
  );
  assert.equal(p.disco.get(p.api.CHAVE), original);
  await p.api.repositorio.atualizar(itens[0].id, {
    status: 'Resolvida',
    resposta: 'Atendimento concluído.'
  });
  await p.eventosJanela.disparar('focus');
  assert.equal(
    p.elementos['admin-resolvidas'].textContent,
    String(esperado.status.find(i => i.rotulo === 'Resolvida').valor + 1)
  );
  assert.equal((await p.api.repositorio.buscarPorId(itens[0].id)).historico.length, 1);
});

test('Etapa 1.8: paginação preserva filtros e ordenação, reinicia ao mudar critérios e ajusta redução da base', async () => {
  const { painel: p, itens } = await dashboardTemporario();
  assert.equal(p.elementos['admin-linhas'].children.length, 10);
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 1 de 6');
  await p.elementos['admin-proxima'].disparar('click');
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 2 de 6');
  p.elementos['admin-tamanho'].value = '25';
  await p.elementos['admin-tamanho'].disparar('change');
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 1 de 3');
  p.elementos['admin-ordem'].value = 'protocolo';
  await p.elementos['admin-ordem'].disparar('change');
  await p.elementos['admin-proxima'].disparar('click');
  assert.equal(p.elementos['admin-linhas'].children[0].children[0].textContent, 'OC-2026-0026');
  const linha = p.elementos['admin-linhas'].children[0];
  const grafico = p.elementos['grafico-status'].children[0];
  await p.eventosJanela.disparar('focus');
  assert.equal(p.elementos['admin-linhas'].children[0], linha);
  assert.equal(p.elementos['grafico-status'].children[0], grafico);
  p.elementos['filtro-status'].value = 'Recebida';
  await p.elementos['filtro-status'].disparar('change');
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 1 de 1');
  assert.equal(p.elementos['admin-ordem'].value, 'protocolo');
  await p.elementos['limpar-filtros'].disparar('click');
  assert.equal(p.elementos['admin-ordem'].value, 'recentes');
  assert.equal(p.elementos['admin-tamanho'].value, '10');
  await p.elementos['admin-proxima'].disparar('click');
  p.disco.set(p.api.CHAVE, JSON.stringify({ versao: 1, ocorrencias: itens.slice(0, 2) }));
  await p.eventosJanela.disparar('storage', { key: p.api.CHAVE });
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 1 de 1');
  assert.equal(p.elementos['admin-proxima'].disabled, true);
  p.elementos['filtro-busca'].value = 'inexistente';
  await p.elementos['filtro-busca'].disparar('input');
  assert.equal(p.elementos['admin-pagina'].textContent, 'Página 0 de 0');
  assert.equal(p.elementos['admin-exportar'].disabled, true);
  assert.equal(p.elementos['admin-anterior'].disabled, true);
});

test('Etapa 1.8: período combina com os filtros existentes, mostra erro e limpa corretamente', async () => {
  const { painel: p, itens, original } = await dashboardTemporario();
  const exemplo = itens[0];
  for (const [id, valor] of Object.entries({
    status: exemplo.status,
    tipo: exemplo.tipo,
    gravidade: exemplo.gravidade,
    busca: exemplo.protocolo.toLowerCase(),
    inicio: '2026-11-01',
    fim: '2026-11-01'
  }))
    p.elementos['filtro-' + id].value = valor;
  await p.elementos['admin-filtros'].disparar('submit');
  assert.equal(p.elementos['admin-linhas'].children.length, 1);
  p.elementos['filtro-inicio'].value = '2026-11-02';
  await p.elementos['filtro-inicio'].disparar('change');
  assert.equal(p.elementos['admin-periodo-erro'].hidden, false);
  assert.equal(p.elementos['admin-exportar'].disabled, true);
  assert.equal(p.elementos['filtro-fim'].attributes['aria-invalid'], 'true');
  assert.equal(p.elementos['admin-linhas'].children.length, 0);
  await p.elementos['limpar-filtros'].disparar('click');
  assert.equal(p.elementos['filtro-inicio'].value, '');
  assert.equal(p.elementos['filtro-fim'].value, '');
  assert.equal(p.elementos['admin-periodo-erro'].hidden, true);
  assert.equal(p.elementos['admin-total'].textContent, '55');
  assert.equal(p.disco.get(p.api.CHAVE), original);
});

test('Etapa 1.8: CSV exporta todas as páginas filtradas e a ordem atual, relê a base e revoga a URL', async () => {
  const { painel: p, itens } = await dashboardTemporario();
  p.elementos['admin-ordem'].value = 'protocolo';
  await p.elementos['admin-ordem'].disparar('change');
  await p.elementos['admin-proxima'].disparar('click');
  await p.elementos['admin-exportar'].disparar('click');
  let csv = await p.downloads[0].text();
  assert.equal(csv.split('\r\n').length, 57);
  assert.match(csv.split('\r\n')[1], /OC-2026-0001/);
  assert.match(csv.split('\r\n')[55], /OC-2026-0055/);
  assert.equal(p.revogados.length, 1);
  p.elementos['filtro-gravidade'].value = 'Urgente';
  await p.elementos['filtro-gravidade'].disparar('change');
  // Muda a base sem enviar evento para confirmar a releitura feita pela exportação.
  const base = JSON.parse(p.disco.get(p.api.CHAVE));
  base.ocorrencias = base.ocorrencias.filter(
    i => i.id !== itens.find(i => i.gravidade === 'Urgente').id
  );
  p.disco.set(p.api.CHAVE, JSON.stringify(base));
  await p.elementos['admin-exportar'].disparar('click');
  csv = await p.downloads[1].text();
  assert.equal(
    csv.split('\r\n').length,
    base.ocorrencias.filter(i => i.gravidade === 'Urgente').length + 2
  );
  p.disco.set(p.api.CHAVE, '{invalido');
  await p.elementos['admin-exportar'].disparar('click');
  assert.equal(p.downloads.length, 2);
  assert.match(p.elementos['admin-mensagem'].textContent, /preservados/);
  p.sessao.delete('sgo:adminLogado');
  await p.elementos['admin-exportar'].disparar('click');
  assert.equal(p.downloads.length, 2);
});

test('Etapa 1.8: base vazia tem gráficos zerados; falha de armazenamento limpa análise antiga', async () => {
  const { painel: p } = await dashboardTemporario(0);
  assert.equal(p.elementos['admin-taxa'].textContent, '—');
  assert.equal(p.elementos['admin-antigas'].textContent, '0');
  assert.equal(p.elementos['admin-exportar'].disabled, true);
  assert.ok(
    p.elementos['grafico-status'].children[1].children.every(el => el.attributes.width === '0')
  );
  p.disco.set(p.api.CHAVE, '{invalido');
  await p.eventosJanela.disparar('storage', { key: p.api.CHAVE });
  assert.equal(p.elementos['admin-prioridade'].textContent, '—');
  assert.equal(p.elementos['admin-antigas'].textContent, '—');
  assert.equal(p.elementos['grafico-status'].children.length, 0);
  assert.equal(p.elementos['admin-exportar'].disabled, true);
  assert.equal(p.elementos['admin-vazio'].hidden, true);
  assert.equal(p.disco.get(p.api.CHAVE), '{invalido');
});

test('Auditoria 2.0: pendência cruza sete dias durante o mesmo dia e atualiza ao recuperar foco', async () => {
  const a = ambiente();
  const item = (await a.api.repositorio.listar())[0];
  const relogio = { agora: '2026-11-10T12:00:00.000Z' };
  const original = {
    ...item,
    dataCriacao: '2026-11-03T15:00:00.000Z',
    dataAtualizacao: '2026-11-03T15:00:00.000Z'
  };
  a.disco.set(a.api.CHAVE, JSON.stringify({ versao: 1, ocorrencias: [original] }));
  const p = ambiente({
    pagina: 'admin/dashboard.html',
    disco: a.disco,
    sessao: sessaoAdmin(),
    relogio
  });
  await p.pronto();
  assert.equal(p.elementos['admin-antigas'].textContent, '0');
  relogio.agora = '2026-11-10T16:00:00.000Z';
  await p.eventosJanela.disparar('focus');
  assert.equal(p.elementos['admin-antigas'].textContent, '1');
  assert.match(
    p.elementos['admin-linhas'].children[0].children[3].children[0].textContent,
    /7 dias/
  );
});

test('Auditoria 2.0: falha no carregamento da galeria não libera consulta antiga após navegação', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  const item = await a.api.repositorio.criar(
    { tipo: 'Lixo', gravidade: 'Baixa', descricao: 'Teste', latitude: -28, longitude: -49 },
    [arquivoFoto()]
  );
  const c = ambiente({ pagina: 'consultar.html', disco: a.disco, indexedDB: idb });
  await c.pesquisar(item.protocolo);
  await c.eventosJanela.disparar('pagehide');
  await aguardarFotos(c);
  assert.equal(parteGaleria(c, 'resultado-fotos', 'photo-grid').children.length, 0);
  await c.eventosJanela.disparar('pageshow', { persisted: true });
  await aguardarFotos(c);
  assert.equal(parteGaleria(c, 'resultado-fotos', 'photo-grid').children.length, 1);
});

test('Auditoria 2.0: preparação sem referência mostra aviso no cadastro e permite seguir sem fotos', async () => {
  const idb = criarIndexedDB();
  const a = ambiente({ indexedDB: idb, locks: criarLocks() });
  await a.api.repositorio.listar();
  const lote = await a.anexos.preparar({ id: 'pendente', dataCriacao: new Date().toISOString() }, [
    arquivoFoto()
  ]);
  const c = ambiente({ disco: a.disco, indexedDB: idb, locks: criarLocks() });
  await aguardarFotos(c);
  assert.equal(c.elementos['fotos-mensagem'].hidden, false);
  assert.match(c.elementos['fotos-mensagem'].textContent, /preservados/);
  assert.ok(idb.dados.get('fotografias').has(lote.anexosIds[0]));
  c.carregarMapa();
  c.clicar();
  c.preencher();
  await c.enviar();
  assert.equal(c.elementos['cadastro-sucesso'].hidden, false);
  assert.ok(idb.dados.get('fotografias').has(lote.anexosIds[0]));
});
