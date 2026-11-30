(function () {
  'use strict';

  function criarBase(elemento, aoAvisar, instrucao) {
    if (!window.L)
      throw new Error(
        'Não foi possível carregar o Leaflet. Verifique sua conexão e recarregue a página.'
      );
    const L = window.L;
    const mapa = L.map(elemento, {
      scrollWheelZoom: false,
      worldCopyJump: true,
      zoomControl: false
    });
    mapa.setView([-28.6773, -49.369], 14);
    L.control.zoom({ zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' }).addTo(mapa);
    let carregouImagem = false;
    let houveErro = false;
    const camada = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    camada.on('loading', () => {
      houveErro = false;
      carregouImagem = false;
      aoAvisar('Carregando mapa… Aguarde as imagens.', false);
    });
    camada.on('tileload', () => {
      carregouImagem = true;
    });
    camada.on('tileerror', () => {
      houveErro = true;
      aoAvisar(
        'Não foi possível carregar parte do mapa. Verifique sua conexão e recarregue a página.',
        true
      );
    });
    camada.on('load', () => {
      if (!houveErro && carregouImagem) aoAvisar(`Mapa carregado. ${instrucao}`, false);
    });
    camada.addTo(mapa);
    return { L, mapa, imagensCarregadas: () => carregouImagem && !houveErro };
  }

  function criarSeletor(elemento, aoSelecionar, aoAvisar) {
    const { L, mapa, imagensCarregadas } = criarBase(
      elemento,
      aoAvisar,
      'Clique no local da ocorrência.'
    );
    let marcador = null;
    let localizacao = null;
    let habilitado = true;

    function selecionar(ponto) {
      if (!habilitado || !imagensCarregadas()) return;
      const normalizado = ponto.wrap();
      if (
        !Number.isFinite(normalizado.lat) ||
        Math.abs(normalizado.lat) > 90 ||
        !Number.isFinite(normalizado.lng) ||
        Math.abs(normalizado.lng) > 180
      )
        return;
      localizacao = { latitude: normalizado.lat, longitude: normalizado.lng };
      if (marcador) {
        marcador.setLatLng(normalizado);
      } else {
        marcador = L.marker(normalizado, {
          title: 'Local selecionado',
          alt: 'Marcador da ocorrência',
          icon: L.divIcon({
            className: 'occurrence-marker',
            html: '<span aria-hidden="true"></span>',
            iconSize: [32, 40],
            iconAnchor: [16, 40]
          })
        }).addTo(mapa);
      }
      aoSelecionar({ ...localizacao });
    }
    mapa.on('click', evento => selecionar(evento.latlng));
    elemento.addEventListener('keydown', evento => {
      // Não intercepta Enter nos controles de zoom nem na atribuição do mapa.
      if (evento.key === 'Enter' && evento.target === elemento) {
        evento.preventDefault();
        selecionar(mapa.getCenter());
      }
    });

    return Object.freeze({
      obterLocalizacao: () => (localizacao ? { ...localizacao } : null),
      habilitar: valor => {
        habilitado = valor;
      },
      limpar() {
        if (marcador) mapa.removeLayer(marcador);
        marcador = null;
        localizacao = null;
      },
      redimensionar: () => mapa.invalidateSize()
    });
  }

  function criarGeral(elemento, aoAvisar) {
    const { L, mapa } = criarBase(
      elemento,
      aoAvisar,
      'Clique em um marcador para ver os detalhes.'
    );
    const grupo = L.featureGroup().addTo(mapa);
    const marcadores = new Map();
    const classesStatus = {
      'Recebida': 'status-recebida',
      'Em análise': 'status-analise',
      'Em andamento': 'status-andamento',
      'Resolvida': 'status-resolvida',
      'Cancelada': 'status-cancelada'
    };

    function criarPopup(registro) {
      const conteudo = document.createElement('div');
      conteudo.className = 'occurrence-popup';
      const titulo = document.createElement('strong');
      titulo.textContent = registro.protocolo;
      conteudo.appendChild(titulo);
      const detalhes = document.createElement('dl');
      // Lista explícita de campos públicos. Descrição e resposta nunca entram no popup.
      [
        ['Tipo', registro.tipo],
        ['Gravidade', registro.gravidade],
        ['Status', registro.status]
      ].forEach(([rotulo, valor]) => {
        const termo = document.createElement('dt');
        const texto = document.createElement('dd');
        termo.textContent = rotulo;
        texto.textContent = valor;
        detalhes.appendChild(termo);
        detalhes.appendChild(texto);
      });
      conteudo.appendChild(detalhes);
      return conteudo;
    }

    function enquadrar() {
      if (marcadores.size) mapa.fitBounds(grupo.getBounds(), { padding: [35, 35], maxZoom: 16 });
      else mapa.setView([-28.6773, -49.369], 14);
    }

    return Object.freeze({
      atualizar(registros) {
        grupo.clearLayers();
        marcadores.clear();
        registros.forEach(registro => {
          const marcador = L.marker([registro.latitude, registro.longitude], {
            title: `${registro.protocolo} · ${registro.status}`,
            alt: `Ocorrência ${registro.protocolo}, ${registro.status}`,
            icon: L.divIcon({
              className: `occurrence-marker ${classesStatus[registro.status] || 'status-cancelada'}`,
              html: '<span aria-hidden="true"></span>',
              iconSize: [32, 40],
              iconAnchor: [16, 40],
              popupAnchor: [0, -38]
            })
          })
            .bindPopup(criarPopup(registro), { maxWidth: 280 })
            .addTo(grupo);
          marcadores.set(registro.id, marcador);
        });
        enquadrar();
      },
      enquadrar,
      focar(id) {
        const marcador = marcadores.get(id);
        if (!marcador) return;
        mapa.setView(marcador.getLatLng(), 16);
        marcador.openPopup();
      }
    });
  }

  window.SGOMapa = Object.freeze({ criarSeletor, criarGeral });
})();
