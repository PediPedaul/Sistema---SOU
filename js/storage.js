(function () {
  'use strict';

  const CHAVE = 'sgo:ocorrencias:v1';
  let integridade = Object.freeze({ mensagem: '', parcial: false, exportavel: false });

  function informarIntegridade(mensagem = '', parcial = false, exportavel = false) {
    if (JSON.stringify(integridade) === JSON.stringify({ mensagem, parcial, exportavel })) return;
    integridade = Object.freeze({ mensagem, parcial, exportavel });
    if (typeof window.dispatchEvent === 'function')
      window.dispatchEvent(new Event('sgo:integridade'));
  }
  const TIPOS = Object.freeze([
    'Buraco na via',
    'Iluminação pública',
    'Lixo',
    'Alagamento',
    'Sinalização',
    'Calçada danificada',
    'Outros'
  ]);
  const GRAVIDADES = Object.freeze(['Baixa', 'Média', 'Alta', 'Urgente']);
  const STATUS = Object.freeze([
    'Recebida',
    'Em análise',
    'Em andamento',
    'Resolvida',
    'Cancelada'
  ]);

  function validarOcorrencia(item) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id ||
      typeof item.protocolo !== 'string' ||
      !/^OC-\d{4}-\d{4,}$/.test(item.protocolo) ||
      !Number.isSafeInteger(Number(item.protocolo.slice(8))) ||
      Number(item.protocolo.slice(8)) < 1 ||
      !TIPOS.includes(item.tipo) ||
      !GRAVIDADES.includes(item.gravidade) ||
      !STATUS.includes(item.status) ||
      typeof item.descricao !== 'string' ||
      !item.descricao.trim() ||
      item.descricao.length > 5000 ||
      typeof item.resposta !== 'string' ||
      item.resposta.length > 5000 ||
      (item.anexosIds !== undefined &&
        (!Array.isArray(item.anexosIds) ||
          item.anexosIds.length > 3 ||
          new Set(item.anexosIds).size !== item.anexosIds.length ||
          item.anexosIds.some(id => typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)))) ||
      (item.usuarioId !== undefined &&
        item.usuarioId !== null &&
        (typeof item.usuarioId !== 'string' || !/^[a-f0-9]{32}$/.test(item.usuarioId))) ||
      !Number.isFinite(item.latitude) ||
      Math.abs(item.latitude) > 90 ||
      !Number.isFinite(item.longitude) ||
      Math.abs(item.longitude) > 180 ||
      typeof item.dataCriacao !== 'string' ||
      !Number.isFinite(Date.parse(item.dataCriacao)) ||
      typeof item.dataAtualizacao !== 'string' ||
      !Number.isFinite(Date.parse(item.dataAtualizacao)) ||
      Date.parse(item.dataAtualizacao) < Date.parse(item.dataCriacao)
    ) {
      throw new Error(
        'Há uma ocorrência com dados inválidos. Os registros existentes foram preservados.'
      );
    }
    validarHistorico(item);
  }

  function validarHistorico(item) {
    if (item.historico === undefined) return;
    if (!Array.isArray(item.historico))
      throw new Error('Histórico inválido. Os dados foram preservados.');
    const ids = new Set();
    let anterior = -Infinity;
    let ultimoStatus;
    for (const evento of item.historico) {
      const a = evento?.alteracoes;
      const data = Date.parse(evento?.data);
      const temStatus = a && (a.statusAnterior !== undefined || a.statusNovo !== undefined);
      if (
        !evento ||
        typeof evento.id !== 'string' ||
        !evento.id ||
        ids.has(evento.id) ||
        evento.ocorrenciaId !== item.id ||
        evento.id !== item.id + ':' + evento.data ||
        evento.tipo !== 'atualizacao' ||
        evento.origem !== 'administracao' ||
        typeof evento.data !== 'string' ||
        !Number.isFinite(data) ||
        data < Date.parse(item.dataCriacao) ||
        data > Date.parse(item.dataAtualizacao) ||
        data < anterior ||
        !a ||
        typeof a.respostaAtualizada !== 'boolean' ||
        (temStatus &&
          (!STATUS.includes(a.statusAnterior) ||
            !STATUS.includes(a.statusNovo) ||
            a.statusAnterior === a.statusNovo ||
            (ultimoStatus !== undefined && a.statusAnterior !== ultimoStatus))) ||
        (!temStatus && !a.respostaAtualizada)
      ) {
        throw new Error('Há um evento histórico inválido ou repetido. Os dados foram preservados.');
      }
      ids.add(evento.id);
      anterior = data;
      if (temStatus) ultimoStatus = a.statusNovo;
    }
    if (ultimoStatus !== undefined && ultimoStatus !== item.status)
      throw new Error('O histórico não corresponde ao status atual. Os dados foram preservados.');
  }

  function validarBase(base) {
    if (!base || base.versao !== 1 || !Array.isArray(base.ocorrencias)) {
      throw new Error(
        'Formato de armazenamento não reconhecido. Os dados existentes foram preservados.'
      );
    }
    base.ocorrencias.forEach(validarOcorrencia);
    const eventos = base.ocorrencias.flatMap(item => item.historico || []);
    if (new Set(eventos.map(e => e.id)).size !== eventos.length)
      throw new Error('Há eventos históricos repetidos. Os dados foram preservados.');
    const ids = new Set(base.ocorrencias.map(item => item.id));
    const protocolos = new Set(base.ocorrencias.map(item => item.protocolo));
    if (ids.size !== base.ocorrencias.length || protocolos.size !== base.ocorrencias.length) {
      throw new Error(
        'O armazenamento contém identificadores repetidos. Os dados foram preservados.'
      );
    }
    if (
      base.sequencias !== undefined &&
      (!base.sequencias ||
        typeof base.sequencias !== 'object' ||
        Array.isArray(base.sequencias) ||
        Object.entries(base.sequencias).some(
          ([ano, numero]) => !/^\d{4}$/.test(ano) || !Number.isSafeInteger(numero) || numero < 0
        ))
    ) {
      throw new Error(
        'O contador de protocolos é inválido. Os dados existentes foram preservados.'
      );
    }
    return base;
  }

  function atualizarSequencias(base) {
    // Metadado aditivo na mesma chave. Bases anteriores continuam válidas e mantêm seus registros.
    base.sequencias = { ...base.sequencias };
    base.ocorrencias.forEach(item => {
      const ano = item.protocolo.slice(3, 7);
      base.sequencias[ano] = Math.max(base.sequencias[ano] || 0, Number(item.protocolo.slice(8)));
    });
  }

  function lerTextoBruto() {
    let texto;
    try {
      texto = window.localStorage.getItem(CHAVE);
    } catch {
      const mensagem =
        'O navegador bloqueou o armazenamento local. Permita o armazenamento para usar o sistema.';
      informarIntegridade(mensagem);
      throw new Error(mensagem);
    }
    return texto;
  }

  function lerBase(permitirParcial = false) {
    const texto = lerTextoBruto();
    if (texto === null) {
      informarIntegridade();
      return null;
    }
    let base;
    try {
      base = JSON.parse(texto);
    } catch {
      const mensagem =
        'Não foi possível ler os dados salvos. Eles foram preservados para recuperação.';
      informarIntegridade(mensagem, false, true);
      throw new Error(mensagem);
    }
    try {
      validarBase(base);
      informarIntegridade();
      return base;
    } catch (erro) {
      // Uma visão parcial serve apenas à leitura. A base original nunca é regravada aqui.
      const validos = [];
      if (base?.versao === 1 && Array.isArray(base.ocorrencias)) {
        const ids = new Map();
        const protocolos = new Map();
        base.ocorrencias.forEach(item => {
          if (typeof item?.id === 'string') ids.set(item.id, (ids.get(item.id) || 0) + 1);
          if (typeof item?.protocolo === 'string')
            protocolos.set(item.protocolo, (protocolos.get(item.protocolo) || 0) + 1);
        });
        base.ocorrencias.forEach(item => {
          try {
            validarOcorrencia(item);
            // Não escolhe arbitrariamente entre identidades em conflito, mesmo com um item inválido.
            if (ids.get(item.id) === 1 && protocolos.get(item.protocolo) === 1) validos.push(item);
          } catch {
            // Mantém o item inválido intacto no texto original do armazenamento.
          }
        });
      }
      const mensagem = `${erro.message} Novos cadastros e alterações estão bloqueados até a revisão da base.`;
      informarIntegridade(mensagem, validos.length > 0, true);
      if (permitirParcial && validos.length) return { ...base, ocorrencias: validos };
      throw new Error(mensagem);
    }
  }

  function gravarBase(base) {
    validarBase(base);
    atualizarSequencias(base);
    try {
      window.localStorage.setItem(CHAVE, JSON.stringify(base));
    } catch {
      throw new Error(
        'Não foi possível salvar os dados. Verifique o espaço e a permissão de armazenamento do navegador.'
      );
    }
  }

  function criarDemonstracao() {
    const agora = new Date();
    const ano = agora.getFullYear();
    const exemplos = [
      [
        'Buraco na via',
        'Alta',
        'Buraco próximo ao cruzamento da rua. Registro fictício para demonstração.',
        -28.6773,
        -49.369,
        'Recebida',
        ''
      ],
      [
        'Iluminação pública',
        'Média',
        'Luminária apagada na praça. Registro fictício para demonstração.',
        -28.6811,
        -49.372,
        'Em análise',
        'Solicitação encaminhada para avaliação da equipe.'
      ],
      [
        'Lixo',
        'Média',
        'Acúmulo de resíduos na calçada. Registro fictício para demonstração.',
        -28.6742,
        -49.3652,
        'Em andamento',
        'Equipe de limpeza acionada.'
      ],
      [
        'Sinalização',
        'Baixa',
        'Placa de sinalização danificada. Registro fictício para demonstração.',
        -28.6832,
        -49.3641,
        'Resolvida',
        'Placa substituída pela equipe de manutenção.'
      ],
      [
        'Alagamento',
        'Urgente',
        'Água acumulada após a chuva. Registro fictício para demonstração.',
        -28.6708,
        -49.3771,
        'Em andamento',
        'Equipe no local para avaliação da drenagem.'
      ],
      [
        'Calçada danificada',
        'Alta',
        'Piso irregular junto à praça. Registro fictício para demonstração.',
        -28.686,
        -49.3702,
        'Recebida',
        ''
      ],
      [
        'Outros',
        'Baixa',
        'Registro duplicado de demonstração.',
        -28.6789,
        -49.3605,
        'Cancelada',
        'Cancelada por duplicidade.'
      ],
      [
        'Iluminação pública',
        'Média',
        'Lâmpada com falha intermitente. Registro fictício para demonstração.',
        -28.673,
        -49.3715,
        'Resolvida',
        'Manutenção concluída e iluminação restabelecida.'
      ]
    ];
    return {
      versao: 1,
      ocorrencias: exemplos.map((exemplo, indice) => {
        const [tipo, gravidade, descricao, latitude, longitude, status, resposta] = exemplo;
        const data = new Date(agora);
        // Mantém os exemplos dentro do ano do protocolo, inclusive em 1º de janeiro.
        data.setDate(Math.max(1, data.getDate() - exemplos.length + indice + 1));
        return {
          id: `demo-${ano}-${indice + 1}`,
          protocolo: `OC-${ano}-${String(indice + 1).padStart(4, '0')}`,
          tipo,
          gravidade,
          descricao,
          latitude,
          longitude,
          status,
          resposta,
          dataCriacao: data.toISOString(),
          dataAtualizacao: agora.toISOString()
        };
      })
    };
  }

  function obterBase(permitirParcial = false) {
    const existente = lerBase(permitirParcial);
    // Somente a ausência da chave inicia a demonstração. Uma lista vazia permanece vazia.
    if (existente !== null) return existente;
    const base = criarDemonstracao();
    gravarBase(base);
    return base;
  }

  // Contrato assíncrono: as telas poderão manter as chamadas ao trocar este adaptador por Supabase.
  // Web Locks evita gravações simultâneas entre abas em navegadores que oferecem essa API.
  async function comExclusividade(operacao) {
    if (window.navigator.locks) return window.navigator.locks.request(CHAVE, operacao);
    return operacao();
  }

  function conferirRecuperacao() {
    if (window.sessionStorage.getItem('sgo:adminLogado') !== 'true')
      throw new Error('Entre na administração para revisar fotografias pendentes.');
    // Não usa a leitura parcial: uma referência inválida exige preservação de todos os arquivos.
    return (lerBase() || { ocorrencias: [] }).ocorrencias;
  }

  async function comRecuperacao(operacao) {
    conferirRecuperacao();
    if (!window.navigator.locks || !window.SGOAnexos)
      throw new Error(
        'A recuperação segura requer Web Locks e IndexedDB em localhost/HTTPS. Os arquivos foram preservados.'
      );
    return comExclusividade(async () => {
      conferirRecuperacao();
      const resultado = await operacao(conferirRecuperacao);
      conferirRecuperacao();
      return resultado;
    });
  }

  const repositorio = {
    async inicializar() {
      return comExclusividade(() => obterBase(true).ocorrencias);
    },
    async listar() {
      return comExclusividade(() => obterBase(true).ocorrencias);
    },
    async exportarRecuperacao() {
      // Reutiliza a sessão administrativa existente, sem consultar ou exportar contas.
      if (window.sessionStorage.getItem('sgo:adminLogado') !== 'true')
        throw new Error('Entre na administração para exportar a cópia de recuperação.');
      const texto = lerTextoBruto();
      if (texto === null) throw new Error('Não há dados de ocorrências para exportar.');
      // O envelope é JSON válido inclusive quando o conteúdo original não pode ser interpretado.
      return JSON.stringify({ chave: CHAVE, conteudoBruto: texto }, null, 2);
    },
    async listarDoCidadao() {
      const pessoa = window.SGOCidadaoAuth?.obterSessao();
      if (!pessoa) throw new Error('Entre na sua conta para acessar suas ocorrências.');
      const registros = await this.listar();
      if (window.SGOCidadaoAuth.obterSessao()?.id !== pessoa.id) {
        throw new Error('A sessão cidadã mudou. Acesse novamente seu painel.');
      }
      return registros.filter(item => item.usuarioId === pessoa.id);
    },
    async buscarPorProtocolo(protocolo) {
      const registros = await this.listar();
      const consulta = String(protocolo).replace(/\s+/g, '').toUpperCase();
      return registros.find(item => item.protocolo === consulta) || null;
    },
    async buscarPorId(id) {
      return (await this.listar()).find(item => item.id === id) || null;
    },
    async recuperarAnexos() {
      if (!window.navigator.locks || !window.SGOAnexos) return;
      return comExclusividade(() =>
        window.SGOAnexos.reconciliar((lerBase() || { ocorrencias: [] }).ocorrencias)
      );
    },
    async listarFotografiasPendentes() {
      return comRecuperacao(async conferir => {
        const itens = await window.SGOAnexos.listarPendentes(conferir());
        const atuais = conferir();
        return itens.filter(foto => !atuais.some(item => item.anexosIds?.includes(foto.id)));
      });
    },
    async copiarFotografiaPendente(id) {
      return comRecuperacao(conferir => window.SGOAnexos.copiarPendente(id, conferir));
    },
    async descartarFotografiaPendente(id, confirmacaoId) {
      return comRecuperacao(conferir =>
        window.SGOAnexos.descartarPendente(id, confirmacaoId, conferir)
      );
    },
    async criar(dados, fotografias = []) {
      if (!Array.isArray(fotografias)) throw new Error('Seleção de fotografias inválida.');
      if (fotografias.length && (!window.SGOAnexos || !window.navigator.locks))
        throw new Error(
          'O salvamento seguro de fotografias requer um navegador com Web Locks e IndexedDB. Use um navegador atualizado em localhost/HTTPS ou continue sem fotografias.'
        );
      return comExclusividade(async () => {
        // A sessão é consultada dentro da escrita. O formulário não define o proprietário.
        const pessoa = window.SGOCidadaoAuth?.obterSessao();
        const base = obterBase();
        const agora = new Date();
        atualizarSequencias(base);
        const ano = agora.getFullYear();
        const prefixo = `OC-${ano}-`;
        const sequencia = (base.sequencias[ano] || 0) + 1;
        if (!Number.isSafeInteger(sequencia))
          throw new Error(
            'O limite de protocolos deste ano foi atingido. Nenhum registro foi alterado.'
          );
        const protocolo = prefixo + String(sequencia).padStart(4, '0');
        const registro = {
          id: protocolo,
          protocolo,
          usuarioId: pessoa?.id || null,
          tipo: dados.tipo,
          gravidade: dados.gravidade,
          descricao: typeof dados.descricao === 'string' ? dados.descricao.trim() : '',
          latitude: dados.latitude,
          longitude: dados.longitude,
          status: 'Recebida',
          resposta: '',
          dataCriacao: agora.toISOString(),
          dataAtualizacao: agora.toISOString()
        };
        validarOcorrencia(registro);
        if (fotografias.length) {
          const original = lerTextoBruto();
          let lote;
          try {
            lote = await window.SGOAnexos.preparar(registro, fotografias);
            await window.SGOAnexos.verificarLote(lote);
            if (lerTextoBruto() !== original)
              throw new Error(
                'Os registros mudaram durante o envio. Tente novamente; nenhuma nova ocorrência foi salva.'
              );
            if ((window.SGOCidadaoAuth?.obterSessao()?.id || null) !== registro.usuarioId)
              throw new Error(
                'A conta ativa mudou durante o envio. Confira sua sessão e tente novamente.'
              );
            registro.anexosIds = lote.anexosIds;
            base.ocorrencias.push(registro);
            gravarBase(base);
          } catch (erro) {
            if (lote) {
              try {
                await window.SGOAnexos.finalizar(lote, true, () => {
                  const atuais = (lerBase() || { ocorrencias: [] }).ocorrencias;
                  if (atuais.some(item => item.anexosIds?.some(id => lote.anexosIds.includes(id))))
                    throw new Error('O lote passou a ser referenciado; preserve seus arquivos.');
                });
              } catch {
                throw new Error(
                  `${erro.message} A limpeza das fotografias temporárias ficou pendente. Os arquivos foram preservados para revisão em Administração → Fotografias pendentes. Confira a consulta antes de repetir o cadastro se os registros mudaram durante o envio.`
                );
              }
            }
            throw erro;
          }
          // A ocorrência e todos os Blobs já estão confirmados. Uma falha na remoção
          // do diário é recuperável e não deve induzir o usuário a duplicar o cadastro.
          try {
            await window.SGOAnexos.finalizar(lote);
          } catch {}
          return registro;
        }
        base.ocorrencias.push(registro);
        gravarBase(base);
        return registro;
      });
    },
    async atualizar(id, alteracoes, versaoEsperada) {
      return comExclusividade(() => {
        const base = obterBase();
        const indice = base.ocorrencias.findIndex(item => item.id === id);
        if (indice === -1) throw new Error('Ocorrência não encontrada.');
        const registro = { ...base.ocorrencias[indice] };
        // A comparação ocorre dentro da mesma exclusão da escrita, sem janela entre leitura e gravação.
        if (
          versaoEsperada &&
          ['dataAtualizacao', 'status', 'resposta'].some(
            campo => registro[campo] !== versaoEsperada[campo]
          )
        ) {
          throw new Error(
            'Esta ocorrência mudou em outra página. Copie sua resposta e recarregue antes de salvar novamente.'
          );
        }
        // Apenas os campos administrativos são editáveis; identidade e localização são preservadas.
        if (alteracoes.status !== undefined) registro.status = alteracoes.status;
        if (alteracoes.resposta !== undefined) registro.resposta = alteracoes.resposta;
        const statusMudou = registro.status !== base.ocorrencias[indice].status;
        const respostaMudou = registro.resposta !== base.ocorrencias[indice].resposta;
        const agora = new Date().getTime();
        registro.dataAtualizacao = new Date(
          Math.max(agora, Date.parse(registro.dataAtualizacao) + 1)
        ).toISOString();
        if (statusMudou || respostaMudou) {
          const alteracoesEvento = { respostaAtualizada: respostaMudou };
          if (statusMudou) {
            alteracoesEvento.statusAnterior = base.ocorrencias[indice].status;
            alteracoesEvento.statusNovo = registro.status;
          }
          registro.historico = [
            ...(registro.historico || []),
            {
              id: registro.id + ':' + registro.dataAtualizacao,
              ocorrenciaId: registro.id,
              tipo: 'atualizacao',
              data: registro.dataAtualizacao,
              origem: 'administracao',
              alteracoes: alteracoesEvento
            }
          ];
        }
        validarOcorrencia(registro);
        base.ocorrencias[indice] = registro;
        gravarBase(base);
        return registro;
      });
    }
  };

  window.SGO = Object.freeze({
    repositorio: Object.freeze(repositorio),
    TIPOS,
    GRAVIDADES,
    STATUS,
    CHAVE,
    obterIntegridade: () => integridade
  });
})();
