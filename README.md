# SOU — Sistema de Gestão de Ocorrências Urbanas

Projeto acadêmico de participação cidadã: registro, acompanhamento e atendimento de problemas urbanos, executado inteiramente no navegador, sem servidor.

> **Situação em 16/11/2026 — Versão 2.1, com correções finais de fotografias pendentes.**
> Suíte automatizada: **169 testes aprovados, nenhuma falha** (142 anteriores + 27 novos). As verificações em **navegador real** (layout nas quatro larguras, console, mapas e fotografias reais, recuperação e download, CSV no Excel) **ainda não foram executadas** — veja [I. Testes](#i-testes).
> Esta é uma **demonstração acadêmica**: use somente dados fictícios e não publique o sistema como serviço real.

**Sumário:** [A. Apresentação](#a-apresentação) · [B. Tecnologias](#b-tecnologias) · [C. Estrutura](#c-estrutura) · [D. Instalação e execução](#d-instalação-e-execução) · [E. Área pública](#e-área-pública) · [F. Contas de cidadãos](#f-contas-de-cidadãos) · [G. Administração](#g-administração) · [H. Armazenamento](#h-armazenamento) · [I. Testes](#i-testes) · [J. Limitações](#j-limitações) · [Roteiro de apresentação](#roteiro-sugerido-para-a-apresentação) · [Documentação complementar](#documentação-complementar)

---

## A. Apresentação

### Objetivo

Permitir que o cidadão registre um problema urbano (buraco, iluminação, lixo, alagamento etc.), marque o local no mapa, anexe fotografias e receba um **protocolo** para acompanhar o atendimento. Uma área administrativa demonstrativa consulta os registros, atualiza o status, responde ao cidadão e gera relatórios.

### Contexto acadêmico

- Projeto acadêmico desenvolvido em etapas (1.0 a 2.1). O registro detalhado de cada etapa está em [HISTORICO-ETAPAS.md](HISTORICO-ETAPAS.md).
- **Nenhuma solicitação é enviada a um órgão público.** Os dados ficam somente no navegador de quem usa o sistema.
- Os oito registros de exemplo são **fictícios** e ficam na região de Criciúma/SC.
- Identidade visual **Institucional Editorial Moderno**: fundo creme, azul-escuro, terracota, tipografia editorial e componentes discretos.

### Funcionalidades principais

| Área          | Funcionalidades                                                                                                                                                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pública       | Página inicial com indicadores; registro com seleção do local no mapa, tipo, gravidade, descrição e até três fotografias; protocolo automático; consulta por protocolo com resposta, histórico e fotografias; mapa geral com legenda por status |
| Cidadão       | Cadastro e login demonstrativos; **Meu Painel** com indicadores, filtros e lista das próprias ocorrências; central de notificações com controle de leitura                                                                                               |
| Administração | Login demonstrativo; dashboard com indicadores e três gráficos SVG; filtros combinados, período, seis ordenações e paginação; edição de status e resposta com histórico; visualização de fotografias; exportação CSV                                  |

Histórias de usuário da versão inicial, todas implementadas:

| História | Implementação                                                                       |
| -------- | ----------------------------------------------------------------------------------- |
| US01     | Seleção do ponto no mapa, marcador único reposicionável e coordenadas obrigatórias |
| US02     | Classificação por tipo e gravidade                                                  |
| US03     | Descrição obrigatória, rejeitando texto vazio ou somente espaços                   |
| US04     | Protocolo automático sequencial por ano, destacado na confirmação                  |
| US05     | Consulta por protocolo, ignorando maiúsculas/minúsculas e espaços                  |
| US06     | Exibição da resposta do órgão ou mensagem de ausência de retorno                   |
| US07     | Mapa geral, enquadramento, legenda por status e popups com campos públicos         |
| US08     | Atualização administrativa de status e resposta com data automática                |
| US09     | Dashboard com indicadores, tabela e filtros combinados                             |

---

## B. Tecnologias

| Tecnologia                    | Uso no SOU                                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| HTML5                         | Dez páginas estáticas; `<dialog>` nativo para ampliar fotografias                                                          |
| CSS3 puro                     | Nove folhas de estilo com variáveis CSS e media queries, sem framework                                                     |
| JavaScript puro               | Dezesseis módulos em funções autoexecutáveis, carregados com `defer`; sem compilação, sem npm                              |
| Leaflet 1.9.4                 | Mapas interativos, carregado de `unpkg.com` com verificação de integridade (SRI), somente nas páginas com mapa            |
| OpenStreetMap                 | Imagens do mapa (`tile.openstreetmap.org`)                                                                                 |
| localStorage                  | Ocorrências, contas de cidadãos e estado de leitura das notificações                                                       |
| sessionStorage                | Sessão do cidadão e sessão administrativa, independentes e restritas à aba                                                 |
| IndexedDB                     | Arquivos das fotografias (Blobs) e diário de gravações pendentes                                                           |
| Web Crypto API                | PBKDF2 com SHA-256 e 600.000 iterações para senhas; geração de identificadores e salts aleatórios                          |
| Web Locks API                 | Serializa gravações entre abas; **obrigatória para enviar fotografias**                                                    |
| Node.js (opcional)            | Somente para executar os testes automatizados (`node:test`); a aplicação não depende dele                                  |

O projeto **não usa** frameworks front-end, backend, banco de dados em servidor, PHP, MySQL, Bootstrap ou etapa de compilação. Não existe `package.json`: não há dependências a instalar.

---

## C. Estrutura

```text
MapsDaGurizada/
├── index.html                Página inicial (landing)
├── nova-ocorrencia.html      Registro de ocorrência
├── consultar.html            Consulta por protocolo
├── mapa.html                 Mapa geral de ocorrências
├── cadastro.html             Criação de conta do cidadão
├── login.html                Login do cidadão
├── minhas-ocorrencias.html   Meu Painel (área do cidadão)
├── admin/
│   ├── login.html            Login administrativo
│   ├── dashboard.html        Dashboard, tabela, filtros e exportação CSV
│   └── ocorrencia.html       Detalhes e atendimento de uma ocorrência
├── css/                      Nove folhas de estilo (tabela abaixo)
├── js/                       Dezessete módulos (tabela abaixo)
├── assets/                   Marca, ilustrações e imagens da página inicial
├── tests/                    Sete arquivos de teste + apoio em tests/helpers/
├── backups/                  ZIPs do código antes de cada etapa (sem dados do navegador)
├── .prettierrc.json          Regras de formatação
├── .prettierignore           Pastas e arquivos fora da formatação
├── README.md                 Este documento
├── DOCUMENTACAO-TECNICA.md   Arquitetura, dados e fluxos
├── REVISAO-FINAL-2.1.md      Relatório da Etapa 2.1
├── AUDITORIA-2.0.md          Relatório da Etapa 2.0
└── HISTORICO-ETAPAS.md       Registro das etapas 1.0 a 2.0
```

### Páginas

| Página                    | Função                                                     | Acesso                         |
| ------------------------- | ---------------------------------------------------------- | ------------------------------ |
| `index.html`              | Apresentação, atalhos e indicadores gerais                 | Público                        |
| `nova-ocorrencia.html`    | Registro de ocorrência com mapa e fotografias              | Público (vincula se logado)    |
| `consultar.html`          | Consulta por protocolo (aceita `?protocolo=OC-2026-0001`)  | Público                        |
| `mapa.html`               | Mapa com todas as ocorrências                              | Público                        |
| `cadastro.html`           | Criação de conta                                           | Público                        |
| `login.html`              | Login do cidadão (aceita `?retorno=painel`)                | Público                        |
| `minhas-ocorrencias.html` | Meu Painel                                                 | Sessão cidadã                  |
| `admin/login.html`        | Login administrativo                                       | Público                        |
| `admin/dashboard.html`    | Indicadores, gráficos, tabela, filtros e CSV               | Sessão administrativa          |
| `admin/ocorrencia.html`   | Detalhes, mapa, fotos, histórico e atendimento (`?id=…`)   | Sessão administrativa          |

### Módulos JavaScript

| Arquivo                     | Responsabilidade                                                                                   | Expõe                |
| --------------------------- | -------------------------------------------------------------------------------------------------- | -------------------- |
| `js/storage.js`             | Repositório de ocorrências: validação, protocolo, gravação, histórico, integridade e recuperação   | `SGO`                |
| `js/app.js`                 | Cabeçalho, menu, rodapé, aviso de integridade e indicadores da página inicial (todas as páginas)   | —                    |
| `js/cidadaos-storage.js`    | Repositório de contas de cidadãos                                                                  | `SGOCidadaos`        |
| `js/cidadao-auth.js`        | Cadastro, login, sessão e logout do cidadão (Web Crypto)                                           | `SGOCidadaoAuth`     |
| `js/cidadao-ui.js`          | Identificação no cabeçalho e formulários de cadastro/login                                         | —                    |
| `js/acompanhamento.js`      | Histórico de alterações e regras das notificações                                                  | `SGOAcompanhamento`  |
| `js/notificacoes-ui.js`     | Sino e central de notificações                                                                     | —                    |
| `js/mapa.js`                | Criação dos mapas Leaflet (seleção de local e visão geral)                                         | `SGOMapa`            |
| `js/mapa-geral.js`          | Página do mapa geral                                                                               | —                    |
| `js/ocorrencias.js`         | Formulário de registro                                                                             | —                    |
| `js/consulta.js`            | Página de consulta                                                                                 | —                    |
| `js/minhas-ocorrencias.js`  | Meu Painel                                                                                         | —                    |
| `js/anexos.js`              | Validação e armazenamento das fotografias no IndexedDB                                             | `SGOAnexos`          |
| `js/anexos-ui.js`           | Seletor de fotos (cadastro) e galeria com ampliação (consulta e administração)                     | `SGOAnexosUI`        |
| `js/anexos-recuperacao.js` | Revisão administrativa de arquivos sem referência: cópia e descarte individual confirmado | — |
| `js/admin.js`               | Login, proteção e logout administrativos; edição da ocorrência                                     | —                    |
| `js/dashboard.js`           | Indicadores, gráficos, filtros, ordenação, paginação e CSV                                         | `SGODashboard`       |

### Folhas de estilo

| Arquivo                  | Conteúdo                                                                         |
| ------------------------ | -------------------------------------------------------------------------------- |
| `css/style.css`          | Base: tipografia, botões, formulários, mapas, badges de status, utilitários       |
| `css/landing.css`        | Identidade visual institucional (paleta efetiva) e página inicial                |
| `css/publicas.css`       | Páginas internas públicas e administrativas                                      |
| `css/conta.css`          | Contas de cidadãos e área de identificação do cabeçalho                          |
| `css/painel.css`         | Meu Painel                                                                       |
| `css/anexos.css`         | Seletor de fotografias, galeria e janela de ampliação                            |
| `css/acompanhamento.css` | Histórico e central de notificações                                              |
| `css/admin.css`          | Área administrativa                                                              |
| `css/dashboard.css`      | Análise, gráficos, controles e paginação do dashboard                            |

A ordem dos `<script>` em cada página importa (dependências entre módulos). Detalhes de arquitetura, dependências e formatos de dados estão em [DOCUMENTACAO-TECNICA.md](DOCUMENTACAO-TECNICA.md).

---

## D. Instalação e execução

### Requisitos

- **Navegador atualizado** (Chrome, Edge, Firefox ou Safari em versões recentes) com localStorage, sessionStorage, IndexedDB, Web Crypto (`crypto.subtle`), Web Locks (`navigator.locks`), `<dialog>` e `Image.decode()`. As versões mínimas não foram testadas neste projeto.
- **Contexto seguro:** Web Crypto e Web Locks só funcionam em `localhost`, `127.0.0.1` ou HTTPS.
- **Internet:** o Leaflet vem de `unpkg.com` e as imagens do mapa de `tile.openstreetmap.org`. Sem eles, os mapas não carregam e **não é possível registrar ocorrências**, porque o local é obrigatório. Consulta, painel e administração continuam funcionando.
- **VS Code com a extensão Live Server** (recomendado).
- **Node.js**, somente para os testes (verificado com a versão 22.20.0).

### Passo a passo (VS Code + Live Server)

1. Abra a pasta do projeto em **Arquivo → Abrir Pasta**.
2. Se necessário, abra **Extensões** (`Ctrl+Shift+X`), procure **Live Server** (Ritwick Dey) e instale.
3. Clique com o botão direito em `index.html` → **Open with Live Server**.
4. O navegador abre o sistema, normalmente em `http://127.0.0.1:5500/index.html` (a porta pode variar).
5. Navegue pelos links do sistema, sempre no **mesmo endereço e porta**.

Não há instalação de dependências nem compilação. O Live Server apenas serve os arquivos estáticos.

### Cuidados com o endereço

- Os dados pertencem à **origem** (protocolo + endereço + porta). `file://`, `http://localhost:5500` e `http://127.0.0.1:5500` têm dados **diferentes**.
- Abrir `index.html` diretamente (`file://`) não é recomendado: dependendo do navegador, o armazenamento pode ser bloqueado ou separado.
- Acessar pelo IP da rede em HTTP (por exemplo, pelo celular) não é contexto seguro: o cadastro de contas e o envio de fotografias ficam indisponíveis.

---

## E. Área pública

### Registro de ocorrência — `nova-ocorrencia.html`

1. Aguarde o mapa carregar e clique no local do problema. Clicar em outro ponto reposiciona o marcador (há sempre um só). Pelo teclado: foque o mapa, mova com as setas e `+`/`−` e pressione `Enter` para marcar o centro.
2. Escolha o **tipo** (Buraco na via, Iluminação pública, Lixo, Alagamento, Sinalização, Calçada danificada, Outros) e a **gravidade** (Baixa, Média, Alta, Urgente).
3. Descreva o problema (obrigatório, até 5.000 caracteres).
4. Opcionalmente, adicione até três fotografias.
5. Registre. O sistema gera o protocolo `OC-AAAA-NNNN`, o status inicial **Recebida** e as datas. O botão **Copiar protocolo** orienta a cópia manual se o navegador bloquear a área de transferência.

Visitantes podem registrar. Se houver um cidadão logado, a ocorrência é vinculada à conta ativa **no momento da gravação**. A seleção do local só é aceita depois que as imagens do mapa carregam sem erro.

### Consulta — `consultar.html`

- Pesquisa pelo protocolo, ignorando espaços e maiúsculas/minúsculas. Também abre diretamente por link: `consultar.html?protocolo=OC-2026-0009` (usado pelo Meu Painel e pelas notificações).
- Exibe tipo, gravidade, status, descrição, coordenadas, datas de criação e de última atualização, resposta do órgão (ou "Ainda não há retorno do órgão responsável."), histórico de alterações e fotografias.
- Atualiza o resultado quando outra aba altera os dados.

### Mapa geral — `mapa.html`

- Mostra todas as ocorrências, com marcadores coloridos por status e legenda.
- Os popups exibem **somente** protocolo, tipo, gravidade e status.
- **Enquadrar todas** ajusta a visualização. A lista **Localizar um registro no mapa** abre o popup de qualquer registro, inclusive quando vários estão no mesmo ponto.

### Fotografias

- Formatos JPG/JPEG, PNG e WebP; até **três** por ocorrência; **5 MB** por arquivo e **15 MB** no total.
- Cada arquivo é conferido pelo tipo declarado, pela assinatura dos bytes e por decodificação. Arquivos repetidos (mesmo nome, tamanho, tipo e data de modificação) são recusados. Tentativas inválidas não removem as fotos já aceitas.
- Prévia e remoção antes do envio; é possível adicionar fotos em mais de uma seleção.
- São guardadas no IndexedDB **como arquivos originais**, sem compressão e sem remoção de metadados.
- Aparecem na consulta (**Fotografias da ocorrência**) e no atendimento administrativo (**Registro fotográfico**). As miniaturas abrem uma janela de ampliação que fecha pelo botão ou por `Esc`, devolvendo o foco.
- Não é possível editar ou excluir fotografias vinculadas depois do cadastro.
- Se o envio falhar, o formulário mantém os dados e oferece **Tentar novamente**, **Cancelar envio** ou **Registrar sem fotografias**.

---

## F. Contas de cidadãos

### Cadastro — `cadastro.html`

Nome (até 120 caracteres), e-mail (até 254, único, comparado em minúsculas), senha (8 a 1.024 caracteres) e confirmação idêntica. O cadastro **não** inicia a sessão: depois dele, faça o login. A senha não é armazenada; o sistema guarda apenas uma credencial derivada por PBKDF2, com salt individual.

### Login — `login.html`

E-mail e senha, com mensagem genérica para credenciais inválidas. Após entrar, o cabeçalho das páginas públicas mostra **Olá, Nome**, **Meu Painel**, o sino de notificações e **Sair**. A sessão vale para a aba atual e permanece após recarregar a página; **Sair** a encerra sem apagar contas nem ocorrências.

### Meu Painel — `minhas-ocorrencias.html`

- Exige login: sem sessão, redireciona para `login.html?retorno=painel` e volta ao painel depois de entrar. A sessão administrativa não dá acesso ao painel.
- Lista somente as ocorrências vinculadas à conta, das mais recentes para as mais antigas.
- Indicadores: total, aguardando atendimento (Recebida + Em análise), em andamento e resolvidas. Consideram **todos** os registros da conta, independentemente dos filtros; canceladas entram apenas no total.
- Filtros por parte do protocolo, status e tipo, combináveis; **Limpar filtros** restaura a lista.
- **Ver detalhes** abre a consulta pública daquele protocolo.
- Ocorrências registradas como visitante (ou antes da criação das contas) não aparecem no painel; não existe reivindicação de registros.

### Notificações

- Sino no cabeçalho das páginas públicas, com contador de não lidas.
- Cada notificação corresponde a uma alteração feita pela administração em uma ocorrência da conta (mudança de status e/ou resposta), posterior à criação da conta.
- Marcar uma ou todas como lidas; o estado de leitura fica salvo no navegador, por conta, e permanece após o logout.
- **Abrir ocorrência** leva à consulta. `Esc` fecha a central.
- São notificações internas: não há e-mail, push ou envio externo.

---

## G. Administração

### Login demonstrativo — `admin/login.html`

- **Usuário:** `admin`
- **Senha:** `admin123`

As credenciais aparecem na própria tela de login. A sessão vale para a aba e é encerrada por **Sair**. Dashboard e atendimento redirecionam ao login quando não há sessão, inclusive ao voltar pelo histórico do navegador. **Essa proteção é apenas demonstrativa** (veja [J. Limitações](#j-limitações)).

### Dashboard — `admin/dashboard.html`

- **Seis indicadores:** total e um por status (Recebida, Em análise, Em andamento, Resolvida, Cancelada).
- **Quatro indicadores adicionais:** taxa de resolução (Resolvidas ÷ total), alta prioridade (Alta + Urgente), aguardando atendimento (Recebida + Em análise) e pendentes há sete dias ou mais (exclui Resolvida e Cancelada; referência demonstrativa, não é prazo oficial).
- **Três gráficos de barras em SVG:** status, tipo e gravidade, com rótulos e valores em texto como alternativa acessível.
- Indicadores e gráficos usam **toda a base**, independentemente dos filtros da tabela.

### Filtros, ordenação e paginação

- Filtros combináveis: status, tipo, gravidade, protocolo ou trecho da descrição (sem diferenciar acentos e maiúsculas) e período de criação (datas inicial e final inclusivas, no fuso do navegador). Período inválido ou invertido gera mensagem e bloqueia a exportação.
- Seis ordenações: mais recentes, mais antigas, maior gravidade, menor gravidade, status e protocolo.
- 10, 25 ou 50 registros por página. **Limpar filtros** restaura todos os critérios.

### Atendimento e histórico — `admin/ocorrencia.html?id=…`

- Mostra todos os dados, a localização no mapa, as fotografias e o histórico de alterações.
- Permite editar **somente** o status e a resposta ao cidadão (opcional, até 5.000 caracteres). Tipo, gravidade, descrição, localização, protocolo e fotografias não são editáveis.
- Cada salvamento que altera status e/ou resposta cria **um** evento no histórico (status anterior → novo e indicação de resposta atualizada). Salvar sem mudanças não cria evento, mas atualiza a data de última atualização.
- Se a ocorrência foi alterada em outra aba depois de aberta, o salvamento é recusado com orientação para recarregar.

### Exportação CSV

**Exportar relatório** relê os dados, aplica os filtros e a ordenação atuais e exporta **todas as páginas** do resultado:

- arquivo `sou-relatorio-ocorrencias-AAAA-MM-DD.csv` (a data do nome segue o horário UTC);
- UTF-8 com BOM, separador `;`, quebras de linha CRLF, datas em formato brasileiro e coordenadas com vírgula decimal;
- colunas: Protocolo, Tipo, Gravidade, Status, Data de criação, Última atualização, Latitude, Longitude;
- textos que poderiam ser interpretados como fórmula recebem um apóstrofo inicial.

O CSV **não inclui** descrição, resposta, contas, histórico ou fotografias. É um relatório, não um backup.

### Cópia de recuperação

Se os dados de ocorrências estiverem ilegíveis ou inconsistentes, as páginas mostram um aviso. Na administração aparece **Exportar cópia de recuperação (JSON)**, que gera `sou-recuperacao-ocorrencias.json` com o texto bruto armazenado. O arquivo não contém contas, sessões nem fotografias.

---

## H. Armazenamento

Tudo é salvo no navegador, separado por origem (endereço + porta):

| Armazenamento  | Chave / banco                               | Conteúdo                                                            | Duração                               |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------- |
| localStorage   | `sgo:ocorrencias:v1`                        | Ocorrências, histórico e contador de protocolos                     | Até limpar os dados do site           |
| localStorage   | `sgo:cidadaos:v1`                           | Contas: nome, e-mail, credencial derivada, salt e data de criação   | Até limpar os dados do site           |
| localStorage   | `sgo:notificacoes-lidas:v1:<id-da-conta>`   | Identificadores das notificações lidas                              | Até limpar os dados do site           |
| sessionStorage | `sgo:cidadaoSessao:v1`                      | Identificador da conta logada                                       | Até fechar a aba ou clicar em Sair    |
| sessionStorage | `sgo:adminLogado`                           | Indicador de sessão administrativa (`"true"`)                       | Até fechar a aba ou clicar em Sair    |
| IndexedDB      | banco `sgo:anexos:v1`                       | Fotografias (`fotografias`) e diário de gravações (`pendencias`)    | Até limpar os dados do site           |

**Diferenças entre os mecanismos**

- **localStorage:** texto (JSON), síncrono, permanente na origem até ser apagado. Guarda os dados estruturados.
- **sessionStorage:** texto, restrito a uma aba. Ao fechar a aba, a sessão termina. Duplicar uma aba pode copiar a sessão, conforme o navegador.
- **IndexedDB:** banco assíncrono e transacional, adequado a arquivos binários. Guarda as fotografias; as ocorrências guardam apenas os identificadores das fotos.

**Dados de demonstração:** os oito exemplos são criados **somente** quando a chave `sgo:ocorrencias:v1` não existe. Uma lista vazia continua vazia. Em uma base nova de 2026, o primeiro cadastro gera `OC-2026-0009`.

**Integridade:** dados inválidos nunca são reparados ou sobrescritos automaticamente. Registros válidos continuam visíveis em leitura parcial, com aviso, e novos cadastros e edições ficam bloqueados até a revisão da base.

**Limitações de persistência**

- Os dados existem apenas no navegador, perfil e origem usados. **Não há sincronização** entre computadores, navegadores ou perfis.
- Limpar os dados do site, usar janela anônima ou atingir a cota do navegador pode apagar ou impedir a gravação de dados.
- Não existe backup automático. Os ZIPs em `backups/` contêm somente o código; o CSV e o JSON de recuperação não incluem fotografias nem contas.
- Não há transação conjunta entre localStorage e IndexedDB (veja [Fotografias sem vínculo confirmado](#fotografias-sem-vínculo-confirmado)).

---

## I. Testes

### Execução automatizada

Com Node.js instalado, na pasta do projeto:

```sh
node --test --test-reporter=spec tests/storage.test.cjs tests/cadastro.test.cjs tests/cidadaos.test.cjs tests/anexos.test.cjs tests/dashboard.test.cjs tests/auditoria.test.cjs tests/recuperacao-anexos.test.cjs
```

No Node 22, `node --test` sem argumentos encontra os mesmos sete arquivos. Os testes usam apenas módulos nativos do Node; não há pacotes a instalar.

**Resultado em 16/11/2026:** 169 testes, 169 aprovados, nenhuma falha, nenhum ignorado. Os 142 cenários anteriores continuam aprovados; a expectativa de leituras do teste de persistência agora inclui também a confirmação do lote antes da gravação.

| Arquivo                     | Testes | Foco                                                                                     |
| --------------------------- | -----: | ---------------------------------------------------------------------------------------- |
| `tests/storage.test.cjs`    |     26 | Repositório, protocolos, validação, concorrência, histórico, integridade e recuperação   |
| `tests/cadastro.test.cjs`   |     61 | Fluxos de interface anteriores + recuperação, confirmação, falhas, novo envio e rótulos |
| `tests/cidadaos.test.cjs`   |     39 | Contas, Web Crypto, sessões, Meu Painel e notificações                                   |
| `tests/anexos.test.cjs`     |     14 | Validação e persistência das fotografias, falhas e recuperação conservadora              |
| `tests/dashboard.test.cjs`  |      7 | Indicadores, filtros, períodos, ordenação, paginação e CSV                               |
| `tests/auditoria.test.cjs`  |      3 | Compilação dos scripts, recursos locais, ordem dos scripts, contraste e leitura do CSV   |
| `tests/recuperacao-anexos.test.cjs` | 19 | Interrupção, novo envio independente, cópia, descarte, referências, falhas e múltiplas abas |

**O que os testes simulam:** DOM, Leaflet, localStorage, sessionStorage, IndexedDB, navegação e decodificação de imagens são substitutos em memória. Web Crypto, `File` e `Blob` são os do Node. Os testes **não** usam nem alteram os dados do seu navegador e **não** substituem testes em navegador real.

Formatação: `.prettierrc.json` e `.prettierignore` definem as regras. Na Etapa 2.1, todos os arquivos verificados pelo Prettier (3.6.2) estão conformes.

Nas correções pós-2.1, o Prettier 3.6.2 foi aplicado e conferido somente nos arquivos de código alterados/novos. As configurações existentes ignoram Markdown.

### Verificações manuais pendentes

Nenhuma das verificações abaixo foi executada em navegador real até esta etapa:

- As dez páginas em **1920, 1366, 768 e 390 px**: textos cortados, sobreposição, rolagem, menu, filtros, gráficos, notificações e janelas modais.
- **Console** do navegador durante cadastro, consulta, login/logout, painel, edição e exportação.
- **Mapas reais:** carregamento, zoom, seleção, marcadores, popups e redimensionamento.
- **Fotografias reais** JPG/PNG/WebP: seletor no celular, persistência após recarga e galeria.
- **Histórico e notificações** em uso real, com duas contas e com visitante.
- Teclado (`Tab`, `Esc`, retorno de foco), leitor de tela e contraste nos estados renderizados.
- **Abrir o CSV no Excel** em português: acentos, datas, coordenadas, quantidade e ordem das linhas.
- Várias abas abertas e falta de espaço de armazenamento, em um perfil descartável.
- **Recuperação em origem descartável:** interromper um envio após a preparação IndexedDB; reabrir o cadastro e conferir o aviso; enviar outras fotos e consultar o novo protocolo; abrir Administração → Fotografias pendentes → Verificar pendências; recuperar uma cópia e conferir o download; cancelar o descarte e depois confirmar um único arquivo; recarregar e conferir os arquivos restantes e todas as ocorrências. Repetir com duas abas e conferir o console. Não simular falhas nos dados reais do navegador.

---

## J. Limitações

Este sistema é uma **demonstração acadêmica e não é seguro para implantação pública.**

**Autenticação demonstrativa**

- As credenciais administrativas (`admin`/`admin123`) estão no código JavaScript e na tela de login.
- As sessões são valores no sessionStorage. Qualquer pessoa com acesso ao navegador pode criá-los pelo console e obter acesso à administração ou se passar por outro cidadão.
- As credenciais derivadas e os salts das contas ficam legíveis no localStorage. Não existe recuperação de senha, confirmação de e-mail nem bloqueio por tentativas.

**Ausência de backend**

- Não há servidor, banco central, autorização real nem horário confiável: as datas e o ano do protocolo vêm do relógio do computador.
- Todo controle de acesso é feito no próprio navegador e pode ser contornado.

**Protocolos previsíveis**

- Os protocolos são sequenciais por ano (`OC-2026-0001`, `OC-2026-0002`…). Conhecendo um, é possível consultar os demais.

**Privacidade**

- A consulta por protocolo é pública e mostra descrição, coordenadas, resposta, histórico e fotografias.
- As fotografias são guardadas como arquivos originais, **com os metadados que contiverem** (por exemplo, localização GPS e modelo do aparelho).
- O isolamento entre contas no Meu Painel é apenas demonstrativo. Use somente dados fictícios; evite rostos, documentos e dados pessoais nas fotos e descrições.

**Armazenamento local**

- Os dados podem ser lidos, alterados ou apagados pelo console e pelas ferramentas do navegador.
- Sem Web Locks, não há coordenação entre abas: use uma única aba. O envio de fotografias exige Web Locks.
- A cota de armazenamento depende do navegador; a aplicação não apaga registros para liberar espaço.

### Fotografias sem vínculo confirmado

A gravação com fotos acontece em duas etapas: primeiro as fotos são salvas no IndexedDB (junto com um registro no diário `pendencias`), depois a ocorrência é salva no localStorage. Se a aba for fechada entre as duas etapas, ou se a gravação da ocorrência falhar e a limpeza automática também falhar, as fotos ficam salvas **sem uma ocorrência que comprove o vínculo**.

Desde a Etapa 2.0, o sistema **não apaga** essas fotos por suposição. A correção pós-2.1 mantém essa proteção e elimina o bloqueio global:

- ao abrir o cadastro, diários sem comprovação geram um aviso de preservação e orientação para a administração;
- novos envios independentes com fotos continuam possíveis: cada operação relê e valida **seu próprio diário e seus próprios Blobs** antes de gravar a ocorrência, sem aproveitar IDs de arquivos antigos;
- cadastro sem fotos, consulta, mapa, painel e administração continuam funcionando;
- fotos de outras ocorrências não são afetadas.

Para revisar, entre no login administrativo demonstrativo e abra **Dashboard → Fotografias pendentes → Verificar pendências** (mesmo navegador, endereço e porta). A lista mostra somente nome, ID e tamanho de arquivos não referenciados, inclusive órfãos sem diário; não mostra miniaturas nem presume uma ocorrência de origem.

- **Recuperar cópia** solicita um download individual, sem remover o original. Confira a pasta de downloads; o navegador pode pedir autorização. A cópia mantém os bytes e metadados originais.
- **Descartar…** abre uma confirmação com nome e ID daquele arquivo. Cancelar ou `Esc` não remove nada. Somente a confirmação individual permite descartar; sessão e base completa são relidas, e qualquer referência impede a ação. Foto e atualização do diário são gravadas numa transação IndexedDB atômica.
- A recuperação usa a mesma Web Lock dos cadastros, para não classificar um envio em andamento como pendência. Base ilegível/inválida, falta de Web Locks ou indisponibilidade do IndexedDB impedem a ação, preservando os arquivos.
- A reconciliação automática continua removendo apenas diários inteiramente comprovados, nunca Blobs antigos. Se não puder comprovar, preserva. Não há associação automática, descarte em massa nem reparo de diário malformado. Falhas reais de espaço/permissões ainda podem impedir fotos; registrar sem fotografias continua disponível.

**Outras limitações**

- Mapas dependem de internet e da disponibilidade do unpkg.com e do OpenStreetMap.
- A cópia automática do protocolo depende da permissão do navegador.
- Os rótulos visuais da página inicial, registro e login administrativo mostram **Versão 2.1**. Chaves e versões internas de armazenamento continuam `v1`.

---

## Roteiro sugerido para a apresentação

Use dados fictícios, o mesmo endereço do Live Server e, se possível, um perfil de navegador dedicado.

1. Na página inicial, clique em **Registrar ocorrência**.
2. Clique em um ponto do mapa; clique em outro para mostrar que o marcador é reposicionado.
3. Escolha **Buraco na via**, gravidade **Alta**, e descreva: `Buraco de grande porte próximo ao cruzamento.` Opcionalmente, adicione uma foto.
4. Registre e use **Copiar protocolo**.
5. Em **Consultar**, pesquise o protocolo e confira dados, datas e fotos.
6. Em **Mapa**, localize o registro e abra o popup (somente protocolo, tipo, gravidade e status).
7. Crie uma conta, faça login e registre uma segunda ocorrência, anotando o protocolo. Abra **Meu Painel**.
8. Em **Administração** (`admin`/`admin123`), busque o protocolo da segunda ocorrência, combine filtros e abra **Visualizar / Editar**.
9. Altere o status para **Em andamento** e responda: `A equipe responsável foi acionada para vistoria no local.` Salve.
10. Volte ao dashboard e confira indicadores e gráficos; exporte o CSV.
11. Clique em **Sair** da administração e volte à área pública: o cidadão continua conectado nesta aba. Confira o sino de notificações, o Meu Painel e o histórico na consulta.
12. Recarregue as páginas e confirme que os dados permanecem.

---

## Documentação complementar

| Documento                                          | Conteúdo                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------- |
| [DOCUMENTACAO-TECNICA.md](DOCUMENTACAO-TECNICA.md) | Arquitetura, dependências, formatos de dados, fluxos, sessões e indicadores   |
| [REVISAO-FINAL-2.1.md](REVISAO-FINAL-2.1.md)       | Relatório da Etapa 2.1: organização, redundâncias, testes e recomendações     |
| [AUDITORIA-2.0.md](AUDITORIA-2.0.md)               | Relatório da auditoria e estabilização da Etapa 2.0                           |
| [HISTORICO-ETAPAS.md](HISTORICO-ETAPAS.md)         | Registro completo das etapas 1.0 a 2.0 (README anterior, preservado)          |

### Histórico resumido das etapas

| Etapa                 | Entrega                                                                 | Backup anterior às mudanças                       | Testes ao final |
| --------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- | --------------: |
| 1.0 (Etapas 1 a 5)    | Registro, consulta, mapa, administração e dashboard (US01–US09)         | —                                                 |               — |
| 1.1 a 1.3             | Identidade visual institucional                                         | —                                                 |               — |
| 1.4                   | Contas de cidadãos                                                      | `antes-etapa-1.4-2026-11-11-35b10f07.zip`         |               — |
| 1.5                   | Meu Painel                                                              | `antes-etapa-1.5-2026-11-11-fe49ca95.zip`         |               — |
| Revisão de formatação | Padronização com Prettier e arquivos de configuração                    | `antes-revisao-formatacao-2026-11-11.zip`         |               — |
| Revisão intermediária | Estabilidade do painel e leitura parcial                                | `antes-correcao-pos-revisao-2026-11-13.zip`       |              90 |
| 1.6                   | Fotografias                                                             | `antes-etapa-1.6-2026-11-13.zip`                  |             107 |
| 1.7                   | Histórico e notificações                                                | `antes-etapa-1.7-2026-11-16.zip`                  |             116 |
| 1.8                   | Dashboard avançado e CSV                                                | `antes-etapa-1.8-2026-11-16.zip`                  |             128 |
| 2.0                   | Auditoria e estabilização                                               | `antes-etapa-2.0-2026-11-16.zip`                  |             142 |
| 2.1                   | Revisão final, organização e documentação                               | `antes-etapa-2.1-2026-11-16.zip`                  |             142 |
| Correções pós-2.1 | Confirmação por lote, recuperação segura de fotografias e rótulos | `antes-correcao-pos-2.1-2026-11-16.zip` | 169 |

Os backups contêm somente código e documentação; **não contêm** dados do navegador (ocorrências, contas, sessões ou fotografias). Para recuperar uma versão, extraia o ZIP em outra pasta e compare antes de substituir arquivos.
