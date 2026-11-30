(function () {
  'use strict';
  const formulario = document.getElementById('form-ocorrencia');
  if (!formulario) return;
  const porId = id => document.getElementById(id);
  const tipo = porId('tipo');
  const gravidade = porId('gravidade');
  const descricao = porId('descricao');
  const botao = porId('cadastrar');
  const campos = porId('campos-ocorrencia');
  const erroCadastro = porId('cadastro-erro');
  const sucesso = porId('cadastro-sucesso');
  const elementoMapa = porId('mapa-cadastro');
  let seletor = null;
  let salvando = false;
  let concluido = false;
  const fotos = window.SGOAnexosUI?.criarSeletor();
  const decisao = porId('fotos-decisao');
  // Confirma somente diários comprovados; pendências antigas não bloqueiam novos envios.
  if (window.SGOAnexos && window.indexedDB)
    window.SGO.repositorio.recuperarAnexos().catch(erro => {
      const aviso = porId('fotos-mensagem');
      aviso.textContent = erro.message;
      aviso.hidden = false;
      aviso.classList.add('is-error');
      porId('fotos-recuperacao').hidden = false;
    });

  porId('copiar-protocolo').addEventListener('click', async () => {
    if (!concluido) return;
    const protocolo = porId('protocolo-gerado').textContent;
    const mensagem = porId('copia-mensagem');
    try {
      if (!window.navigator.clipboard) throw new Error('Clipboard indisponível');
      await window.navigator.clipboard.writeText(protocolo);
      mensagem.textContent = 'Protocolo copiado.';
    } catch {
      mensagem.textContent =
        'Não foi possível copiar automaticamente. Selecione o protocolo acima e copie pelo menu do navegador ou com Ctrl+C.';
    }
    mensagem.hidden = false;
  });

  function preencherOpcoes(elemento, opcoes) {
    opcoes.forEach(texto => {
      const opcao = document.createElement('option');
      opcao.value = texto;
      opcao.textContent = texto;
      elemento.appendChild(opcao);
    });
  }
  preencherOpcoes(tipo, window.SGO.TIPOS);
  preencherOpcoes(gravidade, window.SGO.GRAVIDADES);

  function erroCampo(id, mensagem) {
    const alvo = id === 'localizacao' ? elementoMapa : porId(id);
    const aviso = porId(`${id}-erro`);
    aviso.textContent = mensagem;
    aviso.hidden = !mensagem;
    alvo.setAttribute('aria-invalid', String(Boolean(mensagem)));
  }

  function atualizarContagem() {
    porId('descricao-contagem').textContent = `${descricao.value.length} / 5000`;
  }
  [tipo, gravidade, descricao].forEach(elemento => {
    elemento.addEventListener('input', () => erroCampo(elemento.id, ''));
  });
  descricao.addEventListener('input', atualizarContagem);

  try {
    seletor = window.SGOMapa.criarSeletor(
      elementoMapa,
      localizacao => {
        porId('latitude').value = String(localizacao.latitude);
        porId('longitude').value = String(localizacao.longitude);
        porId('latitude-texto').textContent = localizacao.latitude.toFixed(6);
        porId('longitude-texto').textContent = localizacao.longitude.toFixed(6);
        porId('localizacao-texto').textContent =
          'Local selecionado. Clique em outro ponto para ajustar.';
        erroCampo('localizacao', '');
      },
      (mensagem, falha) => {
        porId('mapa-aviso').textContent = mensagem;
        porId('mapa-aviso').classList.toggle('is-error', falha);
      }
    );
    botao.disabled = false;
  } catch (erro) {
    porId('mapa-aviso').textContent = erro.message;
    porId('mapa-aviso').classList.add('is-error');
    botao.disabled = true;
  }

  async function enviar(semFotografias = false) {
    if (salvando || concluido || !seletor) return;
    if (fotos?.ocupado()) {
      erroCadastro.textContent = 'Aguarde a verificação das fotografias antes de enviar.';
      erroCadastro.hidden = false;
      return;
    }
    const arquivos = semFotografias ? [] : fotos?.arquivos() || [];
    decisao.hidden = true;
    erroCadastro.hidden = true;
    const localizacao = seletor.obterLocalizacao();
    const erros = {
      localizacao: localizacao ? '' : 'Selecione o local da ocorrência no mapa antes de cadastrar.',
      tipo: window.SGO.TIPOS.includes(tipo.value) ? '' : 'Selecione um tipo de ocorrência.',
      gravidade: window.SGO.GRAVIDADES.includes(gravidade.value) ? '' : 'Selecione a gravidade.',
      descricao: !descricao.value.trim()
        ? 'Descreva o problema encontrado.'
        : descricao.value.length > 5000
          ? 'A descrição deve ter no máximo 5000 caracteres.'
          : ''
    };
    Object.entries(erros).forEach(([id, mensagem]) => erroCampo(id, mensagem));
    const primeiroErro = Object.keys(erros).find(id => erros[id]);
    if (primeiroErro) {
      erroCadastro.textContent = 'Revise os campos indicados. A ocorrência ainda não foi salva.';
      erroCadastro.hidden = false;
      (primeiroErro === 'localizacao' ? elementoMapa : porId(primeiroErro)).focus();
      return;
    }

    salvando = true;
    campos.disabled = true;
    botao.disabled = true;
    botao.textContent = 'Salvando ocorrência…';
    formulario.setAttribute('aria-busy', 'true');
    seletor.habilitar(false);
    fotos?.bloquear(true);
    try {
      // A identidade, o protocolo, o status inicial e as datas pertencem ao repositório.
      const registro = await window.SGO.repositorio.criar(
        {
          tipo: tipo.value,
          gravidade: gravidade.value,
          descricao: descricao.value.trim(),
          ...localizacao
        },
        arquivos
      );
      concluido = true;
      porId('fotos-recibo').textContent = registro.anexosIds?.length
        ? `${registro.anexosIds.length} fotografia(s) salva(s) com esta ocorrência.`
        : 'Ocorrência registrada sem fotografias.';
      porId('fotos-recibo').hidden = false;
      fotos?.limpar();
      porId('protocolo-gerado').textContent = registro.protocolo;
      porId('data-registro').textContent = new Date(registro.dataCriacao).toLocaleString('pt-BR');
      formulario.hidden = true;
      sucesso.hidden = false;
      sucesso.focus();
    } catch (erro) {
      erroCadastro.textContent = erro.message;
      erroCadastro.hidden = false;
      decisao.hidden = arquivos.length === 0;
    } finally {
      salvando = false;
      formulario.setAttribute('aria-busy', 'false');
      campos.disabled = concluido;
      botao.disabled = concluido;
      botao.textContent = 'Registrar ocorrência';
      seletor.habilitar(!concluido);
      fotos?.bloquear(concluido);
    }
  }
  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    return enviar();
  });
  porId('fotos-tentar').addEventListener('click', () => enviar());
  porId('fotos-continuar').addEventListener('click', () => enviar(true));
  porId('fotos-cancelar').addEventListener('click', () => {
    decisao.hidden = true;
    erroCadastro.textContent =
      'Envio cancelado. Revise o formulário; os campos e fotografias foram mantidos.';
    descricao.focus();
  });

  porId('nova-ocorrencia').addEventListener('click', () => {
    formulario.reset();
    concluido = false;
    campos.disabled = false;
    botao.disabled = false;
    sucesso.hidden = true;
    formulario.hidden = false;
    erroCadastro.hidden = true;
    decisao.hidden = true;
    fotos?.limpar();
    fotos?.bloquear(false);
    ['localizacao', 'tipo', 'gravidade', 'descricao'].forEach(id => erroCampo(id, ''));
    porId('copia-mensagem').hidden = true;
    porId('latitude').value = '';
    porId('longitude').value = '';
    porId('latitude-texto').textContent = '—';
    porId('longitude-texto').textContent = '—';
    porId('localizacao-texto').textContent = 'Nenhum local selecionado.';
    atualizarContagem();
    seletor.limpar();
    seletor.habilitar(true);
    seletor.redimensionar();
    elementoMapa.focus();
  });
})();
