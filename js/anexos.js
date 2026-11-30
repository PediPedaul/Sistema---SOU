(function () {
  'use strict';
  const BANCO = 'sgo:anexos:v1';
  const LIMITE_ARQUIVO = 5 * 1024 * 1024;
  const LIMITE_TOTAL = 15 * 1024 * 1024;
  const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
  const validados = new WeakSet();
  let abertura;

  function erroArmazenamento(erro) {
    return new Error(
      erro?.name === 'QuotaExceededError'
        ? 'Não há espaço para salvar as fotografias neste navegador.'
        : 'Não foi possível acessar ou salvar as fotografias. Verifique as permissões de armazenamento e tente novamente.'
    );
  }

  function abrir() {
    if (abertura) return abertura;
    abertura = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('O IndexedDB está indisponível. Você pode continuar sem fotografias.'));
        return;
      }
      let encerrado = false;
      let pedido;
      try {
        pedido = window.indexedDB.open(BANCO, 1);
      } catch (erro) {
        reject(erroArmazenamento(erro));
        return;
      }
      pedido.onupgradeneeded = () => {
        const banco = pedido.result;
        const fotos = banco.createObjectStore('fotografias', { keyPath: 'id' });
        fotos.createIndex('ocorrenciaId', 'ocorrenciaId');
        banco.createObjectStore('pendencias', { keyPath: 'id' });
      };
      pedido.onblocked = () => {
        encerrado = true;
        reject(
          new Error('Feche outras abas do SOU e tente novamente para abrir o banco de fotografias.')
        );
      };
      pedido.onerror = () => {
        encerrado = true;
        reject(erroArmazenamento(pedido.error));
      };
      pedido.onsuccess = () => {
        const banco = pedido.result;
        if (encerrado) {
          banco.close();
          return;
        }
        banco.onversionchange = () => {
          banco.close();
          abertura = null;
        };
        banco.onclose = () => {
          abertura = null;
        };
        resolve(banco);
      };
    }).catch(erro => {
      abertura = null;
      throw erro;
    });
    return abertura;
  }

  async function transacao(lojas, modo, executar) {
    const banco = await abrir();
    return new Promise((resolve, reject) => {
      let tx;
      let resultado;
      let erroOperacao;
      try {
        tx = banco.transaction(lojas, modo, { durability: 'strict' });
        tx.oncomplete = () => resolve(resultado);
        tx.onabort = () => reject(erroOperacao || erroArmazenamento(tx.error));
        tx.onerror = () => {}; // O abort confirma que nenhuma escrita parcial será aceita.
        executar(
          tx,
          valor => {
            resultado = valor;
          },
          erro => {
            erroOperacao = erro;
            tx.abort();
          }
        );
      } catch (erro) {
        if (tx) {
          try {
            tx.abort();
          } catch {}
        }
        reject(erroArmazenamento(erro));
      }
    });
  }

  function chaveArquivo(arquivo) {
    return JSON.stringify([arquivo.name, arquivo.size, arquivo.type, arquivo.lastModified]);
  }

  function validarLimites(arquivos) {
    if (!Array.isArray(arquivos) || arquivos.length > 3)
      throw new Error('Você pode anexar no máximo três fotografias.');
    if (arquivos.some(arquivo => !arquivo || !TIPOS.includes(arquivo.type)))
      throw new Error('Formato não permitido. Utilize JPG, PNG ou WebP.');
    if (arquivos.some(arquivo => arquivo.size > LIMITE_ARQUIVO))
      throw new Error('A imagem selecionada ultrapassa o limite de 5 MB.');
    if (arquivos.reduce((total, arquivo) => total + arquivo.size, 0) > LIMITE_TOTAL)
      throw new Error('As fotografias ultrapassam o limite total de 15 MB.');
  }

  async function validarArquivo(arquivo) {
    validarLimites([arquivo]);
    if (!(arquivo instanceof Blob) || !arquivo.size)
      throw new Error('O arquivo de imagem está vazio ou é inválido.');
    if (validados.has(arquivo)) return;
    const bytes = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b);
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp =
      [82, 73, 70, 70].every((b, i) => bytes[i] === b) &&
      [87, 69, 66, 80].every((b, i) => bytes[i + 8] === b);
    if (!{ 'image/jpeg': jpg, 'image/png': png, 'image/webp': webp }[arquivo.type])
      throw new Error(
        'O conteúdo do arquivo não corresponde a uma fotografia JPG, PNG ou WebP válida.'
      );
    const url = URL.createObjectURL(arquivo);
    const imagem = new Image();
    try {
      imagem.src = url;
      await imagem.decode();
      if (!imagem.naturalWidth || !imagem.naturalHeight) throw new Error('Sem dimensões');
      validados.add(arquivo);
    } catch {
      throw new Error('Não foi possível decodificar a imagem. Selecione outra fotografia.');
    } finally {
      imagem.removeAttribute('src');
      URL.revokeObjectURL(url);
    }
  }

  async function validarArquivos(arquivos) {
    validarLimites(arquivos);
    const chaves = arquivos.map(chaveArquivo);
    if (new Set(chaves).size !== chaves.length)
      throw new Error('Esta fotografia já foi selecionada.');
    for (const arquivo of arquivos) await validarArquivo(arquivo);
  }

  function novoId() {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  async function preparar(ocorrencia, arquivos) {
    await validarArquivos(arquivos);
    const lote = { id: novoId(), ocorrenciaId: ocorrencia.id, anexosIds: [] };
    const fotos = arquivos.map(arquivo => ({
      id: novoId(),
      ocorrenciaId: ocorrencia.id,
      nomeArquivo: arquivo.name || 'Fotografia',
      tipoMime: arquivo.type,
      tamanho: arquivo.size,
      dataCriacao: ocorrencia.dataCriacao,
      blob: arquivo
    }));
    lote.anexosIds = fotos.map(foto => foto.id);
    await transacao(['fotografias', 'pendencias'], 'readwrite', tx => {
      fotos.forEach(foto => tx.objectStore('fotografias').add(foto));
      tx.objectStore('pendencias').add(lote);
    });
    return lote;
  }

  async function finalizar(lote, descartar = false, conferir = () => {}) {
    await transacao(['fotografias', 'pendencias'], 'readwrite', tx => {
      conferir();
      if (descartar) lote.anexosIds.forEach(id => tx.objectStore('fotografias').delete(id));
      tx.objectStore('pendencias').delete(lote.id);
    });
  }

  function fotoCoerente(foto, id, ocorrenciaId) {
    return (
      foto &&
      foto.id === id &&
      foto.ocorrenciaId === ocorrenciaId &&
      foto.blob instanceof Blob &&
      TIPOS.includes(foto.tipoMime) &&
      foto.tipoMime === foto.blob.type &&
      foto.tamanho === foto.blob.size
    );
  }

  // A confirmação pertence ao lote recém-criado, nunca a uma tentativa anterior.
  async function verificarLote(lote) {
    try {
      const resultado = await transacao(
        ['fotografias', 'pendencias'],
        'readonly',
        (tx, definir) => {
          const item = { fotos: [] };
          definir(item);
          tx.objectStore('pendencias').get(lote.id).onsuccess = e => {
            item.diario = e.target.result;
          };
          lote.anexosIds.forEach((id, indice) => {
            tx.objectStore('fotografias').get(id).onsuccess = e => {
              item.fotos[indice] = e.target.result;
            };
          });
        }
      );
      if (
        !resultado.diario ||
        resultado.diario.ocorrenciaId !== lote.ocorrenciaId ||
        JSON.stringify(resultado.diario.anexosIds) !== JSON.stringify(lote.anexosIds) ||
        lote.anexosIds.some((id, i) => !fotoCoerente(resultado.fotos[i], id, lote.ocorrenciaId))
      )
        throw new Error('O diário ou os arquivos do envio atual não conferem.');
      for (const foto of resultado.fotos) await validarArquivo(foto.blob);
    } catch (erro) {
      throw new Error(
        `Não foi possível confirmar a associação das fotografias deste envio. ${erro.message} A ocorrência não foi salva; tente novamente ou registre sem fotografias.`
      );
    }
  }

  const referenciada = (id, ocorrencias) => ocorrencias.some(item => item.anexosIds?.includes(id));

  async function listarPendentes(ocorrencias) {
    return transacao(['fotografias'], 'readonly', (tx, definir) => {
      const itens = [];
      definir(itens);
      tx.objectStore('fotografias').openCursor().onsuccess = e => {
        const cursor = e.target.result;
        if (!cursor) return;
        const foto = cursor.value;
        // Nenhum Blob ou vínculo presumido é enviado à lista da interface.
        if (
          typeof foto.id === 'string' &&
          /^[a-f0-9]{32}$/.test(foto.id) &&
          !referenciada(foto.id, ocorrencias)
        )
          itens.push({
            id: foto.id,
            nomeArquivo: typeof foto.nomeArquivo === 'string' ? foto.nomeArquivo : 'Fotografia',
            tamanho: foto.blob instanceof Blob ? foto.blob.size : 0
          });
        cursor.continue();
      };
    });
  }

  function exigirPendente(id, ocorrencias) {
    if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id))
      throw new Error('Identificador de fotografia inválido.');
    if (referenciada(id, ocorrencias))
      throw new Error(
        'Esta fotografia está vinculada a uma ocorrência. Nenhum arquivo foi descartado ou disponibilizado pela recuperação.'
      );
  }

  async function copiarPendente(id, conferir) {
    exigirPendente(id, conferir());
    const foto = await transacao(['fotografias'], 'readonly', (tx, definir) => {
      tx.objectStore('fotografias').get(id).onsuccess = e => definir(e.target.result);
    });
    exigirPendente(id, conferir());
    if (!fotoCoerente(foto, id, foto?.ocorrenciaId))
      throw new Error(
        'O arquivo pendente não pôde ser recuperado como fotografia. Ele permanece preservado.'
      );
    await validarArquivo(foto.blob);
    exigirPendente(id, conferir());
    return foto;
  }

  async function descartarPendente(id, confirmacaoId, conferir) {
    if (confirmacaoId !== id)
      throw new Error('Confirme individualmente o descarte desta fotografia.');
    exigirPendente(id, conferir());
    await transacao(['fotografias', 'pendencias'], 'readwrite', (tx, definir, falhar) => {
      tx.objectStore('pendencias').getAll().onsuccess = e => {
        try {
          // Releitura síncrona imediatamente antes das exclusões, dentro da transação.
          exigirPendente(id, conferir());
          tx.objectStore('fotografias').delete(id);
          for (const lote of e.target.result) {
            if (!Array.isArray(lote.anexosIds) || !lote.anexosIds.includes(id)) continue;
            const restantes = lote.anexosIds.filter(item => item !== id);
            if (restantes.length)
              tx.objectStore('pendencias').put({ ...lote, anexosIds: restantes });
            else tx.objectStore('pendencias').delete(lote.id);
          }
        } catch (erro) {
          falhar(erro);
        }
      };
    });
  }

  // Executado pelo repositório sob a mesma Web Lock usada nas gravações de ocorrências.
  async function reconciliar(ocorrencias) {
    const pendencias = await transacao(['pendencias'], 'readonly', (tx, definir) => {
      tx.objectStore('pendencias').getAll().onsuccess = evento => definir(evento.target.result);
    });
    const inconsistente = () =>
      new Error(
        'Há fotografias pendentes de um cadastro anterior ou um diário de anexos inconsistente. Os arquivos foram preservados. Isso não impede um novo envio independente com fotos. A administração pode revisar as pendências; você também pode registrar sem fotografias.'
      );
    // Valida todos os lotes antes de qualquer escrita. Não remove órfãos por inferência.
    const fotosVistas = new Set();
    for (const lote of pendencias) {
      if (
        !lote ||
        typeof lote.id !== 'string' ||
        !/^[a-f0-9]{32}$/.test(lote.id) ||
        typeof lote.ocorrenciaId !== 'string' ||
        !lote.ocorrenciaId ||
        !Array.isArray(lote.anexosIds) ||
        !lote.anexosIds.length ||
        lote.anexosIds.length > 3 ||
        lote.anexosIds.some(
          id => typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) || fotosVistas.has(id)
        ) ||
        new Set(lote.anexosIds).size !== lote.anexosIds.length
      )
        throw inconsistente();
      lote.anexosIds.forEach(id => fotosVistas.add(id));
      const ocorrencia = ocorrencias.find(item => item.id === lote.ocorrenciaId);
      if (
        !ocorrencia ||
        lote.anexosIds.some(id => !ocorrencia.anexosIds?.includes(id)) ||
        ocorrencias.some(
          item =>
            item.id !== lote.ocorrenciaId && item.anexosIds?.some(id => lote.anexosIds.includes(id))
        )
      )
        throw inconsistente();
      const fotos = await transacao(['fotografias'], 'readonly', (tx, definir) => {
        const itens = new Array(lote.anexosIds.length);
        definir(itens);
        lote.anexosIds.forEach((id, indice) => {
          tx.objectStore('fotografias').get(id).onsuccess = evento => {
            itens[indice] = evento.target.result;
          };
        });
      });
      if (
        fotos.some(
          (foto, indice) =>
            !foto ||
            foto.id !== lote.anexosIds[indice] ||
            foto.ocorrenciaId !== lote.ocorrenciaId ||
            !(foto.blob instanceof Blob) ||
            !TIPOS.includes(foto.tipoMime) ||
            foto.tipoMime !== foto.blob.type ||
            foto.tamanho !== foto.blob.size
        )
      )
        throw inconsistente();
    }
    if (pendencias.length)
      await transacao(['pendencias'], 'readwrite', tx => {
        // Somente confirma diários cujas fotos já estão referenciadas e verificadas.
        pendencias.forEach(lote => tx.objectStore('pendencias').delete(lote.id));
      });
  }

  async function listar(ocorrencia) {
    const ids = ocorrencia.anexosIds || [];
    if (!ids.length) return []; // Legado não depende de IndexedDB.
    const fotos = await transacao(['fotografias'], 'readonly', (tx, definir) => {
      const itens = new Array(ids.length);
      definir(itens);
      ids.forEach((id, indice) => {
        tx.objectStore('fotografias').get(id).onsuccess = evento => {
          itens[indice] = evento.target.result;
        };
      });
    });
    for (const foto of fotos) {
      if (
        !foto ||
        foto.ocorrenciaId !== ocorrencia.id ||
        !(foto.blob instanceof Blob) ||
        foto.tipoMime !== foto.blob.type ||
        foto.tamanho !== foto.blob.size
      )
        throw new Error(
          'Uma ou mais fotografias não estão disponíveis neste navegador. Os dados da ocorrência foram preservados.'
        );
      await validarArquivo(foto.blob);
    }
    return fotos;
  }

  window.SGOAnexos = Object.freeze({
    BANCO,
    validarLimites,
    validarArquivo,
    validarArquivos,
    chaveArquivo,
    preparar,
    verificarLote,
    finalizar,
    reconciliar,
    listarPendentes,
    copiarPendente,
    descartarPendente,
    listar
  });
})();
