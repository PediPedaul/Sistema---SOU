(function () {
  'use strict';
  const porId = id => document.getElementById(id);
  const elemento = porId('mapa-geral');
  if (!elemento) return;
  const aviso = porId('mapa-aviso');
  const mensagem = porId('mapa-mensagem');
  const contagem = porId('mapa-contagem');
  const enquadrar = porId('enquadrar-ocorrencias');
  const lista = porId('ocorrencia-no-mapa');
  let visualizador;
  let versaoLeitura = 0;

  try {
    visualizador = window.SGOMapa.criarGeral(elemento, (texto, falha) => {
      aviso.textContent = texto;
      aviso.classList.toggle('is-error', falha);
    });
  } catch (erro) {
    aviso.textContent = erro.message;
    aviso.classList.add('is-error');
    contagem.textContent = 'Mapa indisponível.';
    return;
  }

  function limparLista() {
    const opcao = document.createElement('option');
    opcao.value = '';
    opcao.textContent = 'Selecione uma ocorrência';
    lista.replaceChildren(opcao);
  }

  async function carregar() {
    const versao = ++versaoLeitura;
    try {
      const registros = await window.SGO.repositorio.listar();
      if (versao !== versaoLeitura) return;
      visualizador.atualizar(registros);
      contagem.textContent = `${registros.length} ${registros.length === 1 ? 'ocorrência registrada' : 'ocorrências registradas'}`;
      mensagem.textContent =
        'Nenhuma ocorrência cadastrada. Você pode explorar o mapa ou registrar a primeira ocorrência.';
      mensagem.classList.remove('is-error');
      mensagem.hidden = registros.length > 0;
      enquadrar.disabled = registros.length === 0;
      lista.disabled = registros.length === 0;
      limparLista();
      registros.forEach(registro => {
        const opcao = document.createElement('option');
        opcao.value = registro.id;
        opcao.textContent = `${registro.protocolo} · ${registro.tipo} · ${registro.status}`;
        lista.appendChild(opcao);
      });
    } catch (erro) {
      if (versao !== versaoLeitura) return;
      visualizador.atualizar([]);
      limparLista();
      enquadrar.disabled = true;
      lista.disabled = true;
      contagem.textContent = 'Não foi possível carregar as ocorrências.';
      mensagem.textContent = erro.message;
      mensagem.classList.add('is-error');
      mensagem.hidden = false;
    }
  }
  enquadrar.addEventListener('click', () => visualizador.enquadrar());
  lista.addEventListener('change', () => visualizador.focar(lista.value));
  window.addEventListener('storage', evento => {
    if (evento.key === window.SGO.CHAVE || evento.key === null) return carregar();
  });
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) return carregar();
  });
  carregar();
})();
