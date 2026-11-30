(function () {
  'use strict';
  const porId = id => document.getElementById(id);
  const formulario = porId('form-consulta');
  if (!formulario) return;
  const campo = porId('protocolo');
  const botao = porId('consultar');
  const mensagem = porId('consulta-mensagem');
  const resultado = porId('consulta-resultado');
  const galeria = window.SGOAnexosUI?.criarGaleria(porId('resultado-fotos'));
  let versaoBusca = 0;
  let protocoloExibido = '';

  function avisar(texto, erro = false) {
    mensagem.textContent = texto;
    mensagem.hidden = !texto;
    mensagem.classList.toggle('is-error', erro);
  }

  async function pesquisar(protocolo, moverFoco = true) {
    const versao = ++versaoBusca;
    galeria?.limpar();
    resultado.hidden = true;
    protocoloExibido = '';
    const normalizado = protocolo.replace(/\s+/g, '').toUpperCase();
    campo.value = normalizado;
    campo.setAttribute('aria-invalid', String(!normalizado));
    if (!normalizado) {
      botao.disabled = false;
      formulario.setAttribute('aria-busy', 'false');
      avisar('Informe o número do protocolo para pesquisar.', true);
      campo.focus();
      return;
    }
    botao.disabled = true;
    formulario.setAttribute('aria-busy', 'true');
    avisar('Buscando ocorrência…');
    try {
      const registro = await window.SGO.repositorio.buscarPorProtocolo(normalizado);
      // Uma resposta antiga não pode substituir uma consulta mais recente.
      if (versao !== versaoBusca) return;
      if (!registro) {
        avisar('Ocorrência não encontrada.');
        return;
      }
      ['protocolo', 'tipo', 'gravidade', 'descricao', 'status', 'latitude', 'longitude'].forEach(
        chave => {
          porId(`resultado-${chave}`).textContent = String(registro[chave]);
        }
      );
      ['dataCriacao', 'dataAtualizacao'].forEach(chave => {
        const elemento = porId(`resultado-${chave}`);
        elemento.textContent = new Date(registro[chave]).toLocaleString('pt-BR');
        elemento.setAttribute('datetime', registro[chave]);
      });
      porId('resultado-status').setAttribute('data-status', registro.status);
      porId('resultado-resposta').textContent =
        registro.resposta.trim() || 'Ainda não há retorno do órgão responsável.';
      protocoloExibido = registro.protocolo;
      resultado.hidden = false;
      galeria?.carregar(registro);
      window.SGOAcompanhamento?.exibirHistorico(porId('resultado-historico'), registro);
      avisar('Ocorrência encontrada. Confira os detalhes abaixo.');
      if (moverFoco) resultado.focus();
    } catch (erro) {
      if (versao === versaoBusca) avisar(erro.message, true);
    } finally {
      if (versao === versaoBusca) {
        botao.disabled = false;
        formulario.setAttribute('aria-busy', 'false');
      }
    }
  }

  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    return pesquisar(campo.value);
  });
  campo.addEventListener('input', () => {
    galeria?.limpar();
    ++versaoBusca;
    protocoloExibido = '';
    resultado.hidden = true;
    botao.disabled = false;
    formulario.setAttribute('aria-busy', 'false');
    campo.setAttribute('aria-invalid', 'false');
    avisar('');
  });
  window.addEventListener('storage', evento => {
    if ((evento.key === window.SGO.CHAVE || evento.key === null) && protocoloExibido)
      return pesquisar(protocoloExibido, false);
  });
  window.addEventListener('pageshow', evento => {
    if (evento.persisted && protocoloExibido) return pesquisar(protocoloExibido, false);
  });
  const protocoloInicial = new URLSearchParams(window.location.search).get('protocolo');
  if (protocoloInicial !== null) {
    if (protocoloInicial.length > campo.maxLength && campo.maxLength > 0) {
      avisar(
        'O protocolo informado no link é inválido. Informe o número recebido no cadastro.',
        true
      );
    } else {
      pesquisar(protocoloInicial, false);
    }
  }
})();
