// Substituto de IndexedDB com transações atômicas em memória. Não simula um navegador real.
const { File } = require('node:buffer');
const { webcrypto } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function criarIndexedDB(estado = {}) {
  const dados = new Map();
  const leituras = [];
  let criado = false;
  const banco = {
    close() {},
    createObjectStore(nome) {
      dados.set(nome, new Map());
      return { createIndex() {} };
    },
    transaction(nomes, modo) {
      const copias = new Map(nomes.map(nome => [nome, new Map(dados.get(nome))]));
      let pendentes = 0;
      let encerrada = false;
      const tx = {
        abort() {
          abortar(new Error('AbortError'));
        },
        objectStore(nome) {
          const requisitar = (operacao, chave, valor) => {
            const pedido = {};
            pendentes++;
            setImmediate(() => {
              if (encerrada) return;
              try {
                estado.antesPedido?.(nome, operacao, chave);
                if (estado.falharLeitura && modo === 'readonly') throw new Error('ReadError');
                const loja = copias.get(nome);
                if (operacao === 'add') {
                  if (loja.has(valor.id)) throw new Error('ConstraintError');
                  loja.set(valor.id, structuredClone(valor));
                } else if (operacao === 'put') loja.set(valor.id, structuredClone(valor));
                else if (operacao === 'delete') loja.delete(chave);
                else if (operacao === 'get') {
                  leituras.push([nome, chave]);
                  pedido.result = loja.get(chave);
                } else pedido.result = Array.from(loja.values());
                pedido.onsuccess?.({ target: pedido });
                pendentes--;
                concluir();
              } catch (erro) {
                abortar(erro);
              }
            });
            return pedido;
          };
          return {
            add: valor => requisitar('add', null, valor),
            put: valor => requisitar('put', null, valor),
            delete: chave => requisitar('delete', chave),
            get: chave => requisitar('get', chave),
            getAll: () => requisitar('getAll'),
            openCursor() {
              const pedido = {};
              const itens = Array.from(copias.get(nome).values());
              let indice = 0;
              pendentes++;
              function proximo() {
                setImmediate(() => {
                  if (encerrada) return;
                  if (estado.falharLeitura) {
                    abortar(new Error('ReadError'));
                    return;
                  }
                  const foto = itens[indice++];
                  let continuou = false;
                  pedido.result = foto
                    ? {
                        value: foto,
                        continue() {
                          continuou = true;
                          proximo();
                        }
                      }
                    : null;
                  try {
                    pedido.onsuccess?.({ target: pedido });
                  } catch (erro) {
                    abortar(erro);
                    return;
                  }
                  if (!continuou) {
                    pendentes--;
                    concluir();
                  }
                });
              }
              proximo();
              return pedido;
            }
          };
        }
      };
      function abortar(erro) {
        if (encerrada) return;
        encerrada = true;
        tx.error = erro;
        setImmediate(() => tx.onabort?.({ target: tx }));
      }
      function concluir() {
        setImmediate(() => {
          if (encerrada || pendentes) return;
          if (modo === 'readwrite' && estado.falharEscrita) {
            const erro = new Error('Falha de commit');
            erro.name = estado.falharEscrita;
            abortar(erro);
            return;
          }
          encerrada = true;
          if (modo === 'readwrite') for (const nome of nomes) dados.set(nome, copias.get(nome));
          estado.aoConcluir?.(nomes, modo, dados);
          tx.oncomplete?.({ target: tx });
        });
      }
      concluir();
      return tx;
    }
  };
  return {
    dados,
    leituras,
    estado,
    open() {
      const pedido = {};
      setImmediate(() => {
        if (estado.bloqueado) {
          pedido.onblocked?.();
          return;
        }
        if (estado.falharAbertura) {
          pedido.error = new Error('SecurityError');
          pedido.onerror?.();
          return;
        }
        pedido.result = banco;
        if (!criado) {
          pedido.onupgradeneeded?.();
          criado = true;
        }
        pedido.onsuccess?.();
      });
      return pedido;
    }
  };
}

function criarLocks() {
  const filas = new Map();
  return {
    request(chave, fn) {
      const proxima = (filas.get(chave) || Promise.resolve()).then(fn);
      filas.set(
        chave,
        proxima.catch(() => {})
      );
      return proxima;
    }
  };
}

function imagem(nome = 'fotografia.png', tipo = 'image/png') {
  const cabecalhos = {
    'image/png': [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13],
    'image/jpeg': [255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1],
    'image/webp': [82, 73, 70, 70, 20, 0, 0, 0, 87, 69, 66, 80]
  };
  // A assinatura é real, mas a decodificação abaixo é simulada e não valida estes pixels.
  return new File([new Uint8Array(cabecalhos[tipo] || [1, 2, 3])], nome, {
    type: tipo,
    lastModified: 1
  });
}

function ambiente({
  idb = criarIndexedDB(),
  disco = new Map(),
  locks = criarLocks(),
  falhas = {},
  sessao = new Map(),
  pessoa = { id: 'a'.repeat(32) }
} = {}) {
  const urls = new Map();
  const revogadas = [];
  let numero = 0;
  const URLTeste = {
    createObjectURL(blob) {
      const id = `blob:${++numero}`;
      urls.set(id, blob);
      return id;
    },
    revokeObjectURL(id) {
      revogadas.push(id);
      urls.delete(id);
    }
  };
  class Imagem {
    constructor() {
      this.naturalWidth = 10;
      this.naturalHeight = 10;
    }
    async decode() {
      if (falhas.decode) throw new Error('EncodingError');
    }
    removeAttribute() {}
  }
  const contexto = vm.createContext({
    Blob,
    Image: Imagem,
    URL: URLTeste,
    Event,
    window: {
      indexedDB: idb,
      crypto: webcrypto,
      navigator: { locks },
      sessionStorage: { getItem: chave => sessao.get(chave) ?? null },
      SGOCidadaoAuth: { obterSessao: () => (pessoa.id ? pessoa : null) },
      localStorage: {
        getItem: chave => disco.get(chave) ?? null,
        setItem(chave, valor) {
          if (falhas.localWrite) throw new Error('QuotaExceededError');
          disco.set(chave, valor);
        }
      }
    }
  });
  for (const nome of ['storage', 'anexos'])
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, '../../js', `${nome}.js`), 'utf8'),
      contexto
    );
  return {
    api: contexto.window.SGOAnexos,
    repo: contexto.window.SGO.repositorio,
    disco,
    idb,
    urls,
    revogadas,
    falhas,
    sessao,
    pessoa
  };
}
module.exports = { criarIndexedDB, criarLocks, imagem, ambiente, File };
