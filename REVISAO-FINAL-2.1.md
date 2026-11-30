# Revisão Final 2.1 — SOU

Data: 16/11/2026. Escopo: revisão organizacional, padronização da formatação, identificação de redundâncias e recursos sem uso, documentação e acabamento técnico, **sem mudanças funcionais**. Divisão de responsabilidades: Claude (revisão, formatação, documentação, recomendações); Codex (programação funcional e refatorações).

---

## A. Resumo executivo

- **Estado geral: estável.** Suíte automatizada com **142 testes aprovados antes e depois** da revisão, sem falhas e com exatamente os mesmos 142 nomes de teste. Nenhum teste foi alterado.
- **Código:** a única alteração foi de **espaço em branco** em dois arquivos CSS, aplicada pelo Prettier. Nenhum arquivo JavaScript, HTML, de teste ou de configuração foi modificado — comprovado por comparação de hashes SHA-256 (51 dos 54 arquivos originais idênticos; os três alterados são `README.md`, `css/admin.css` e `css/landing.css`).
- **Formatação:** antes, 2 arquivos fora do padrão Prettier; depois, **todos conformes**.
- **Documentação:** README reorganizado nas seções A–J, nova `DOCUMENTACAO-TECNICA.md`, `HISTORICO-ETAPAS.md` preservando o README anterior byte a byte e este relatório.
- **Redundâncias:** as **sete** apontadas na revisão anterior **continuam presentes**; foram identificadas outras **oito**. Todas documentadas para o Codex, nenhuma refatorada.
- **CSS e recursos:** 24 classes legadas sem uso em `css/style.css`, 1 variável sem uso, paleta definida em dois arquivos e 3 arquivos de `assets/` sem referência (3,1 MB). Nada foi removido.
- **Pendência funcional mais relevante:** uma gravação de fotos interrompida deixa uma pendência que **bloqueia todos os novos envios com fotos** naquela origem, e o sistema não oferece ferramenta para revisá-la. O comportamento agora está documentado; a solução depende do Codex.
- **Verificação em navegador real: continua pendente.** Nesta sessão não havia ferramenta de navegador; nenhuma verificação visual, de console, de mapas reais ou do CSV no Excel foi executada.

---

## B. Arquivos analisados

**54 arquivos do projeto** (todos, exceto a pasta `backups/`), **8 backups** anteriores e o backup criado nesta etapa.

| Categoria        | Qtde | Arquivos                                    | Forma de análise                                                                                                     |
| ---------------- | ---: | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| JavaScript       |   16 | `js/*.js`                                   | Leitura integral de todos os módulos                                                                                 |
| HTML             |   10 | páginas públicas e `admin/`                 | Leitura do conteúdo principal; `<head>` por extração de recursos, scripts e atributos                               |
| CSS              |    9 | `css/*.css`                                 | Análise automatizada (seletores, variáveis, media queries, `!important`, classes × HTML/JS) e leitura dirigida      |
| Testes           |    7 | 6 `tests/*.test.cjs` + `tests/helpers/anexos.cjs` | Execução completa; leitura integral de `auditoria.test.cjs` e dos testes de fotografias; demais por nome e execução |
| Configuração     |    2 | `.prettierrc.json`, `.prettierignore`       | Leitura integral e uso na verificação                                                                                |
| Documentação     |    2 | `README.md`, `AUDITORIA-2.0.md`             | Leitura integral                                                                                                     |
| Recursos         |    8 | `assets/*`                                  | Referências, tamanho, dimensões e hash; inspeção visual das duas imagens não referenciadas                           |
| Backups          |  8+1 | `backups/*.zip`                             | Teste de integridade e busca de referências históricas a recursos e classes                                          |

Os scripts de apoio usados na análise ficaram fora do projeto (pasta temporária da sessão) e não foram incorporados.

---

## C. Alterações realizadas

| # | Arquivo                                   | Alteração                                                                                                                                         |
| - | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 | `backups/antes-etapa-2.1-2026-11-16.zip`  | **Novo.** 54 arquivos (todo o projeto exceto `backups/`), integridade conferida. Nenhum backup anterior foi sobrescrito.                           |
| 2 | `css/admin.css` (linha 70)                | Prettier: quebra de linha após `background-image:` em uma declaração com dois gradientes. Conteúdo idêntico ao original ignorando espaços.       |
| 3 | `css/landing.css` (linha 211)             | Mesma alteração do item 2. Nenhuma cor, medida, seletor ou ordem de regra foi alterada.                                                           |
| 4 | `README.md`                               | Reescrito nas seções A–J pedidas, com roteiro de apresentação, mapa da documentação e histórico resumido das etapas.                              |
| 5 | `DOCUMENTACAO-TECNICA.md`                 | **Novo.** Arquitetura, dependências, ordem dos scripts, modelo de dados, fluxos, fotografias, sessões, histórico, indicadores, concorrência.      |
| 6 | `HISTORICO-ETAPAS.md`                     | **Novo.** README anterior preservado **sem alterações** (conferido byte a byte), com um cabeçalho explicando que é registro histórico.            |
| 7 | `REVISAO-FINAL-2.1.md`                    | **Novo.** Este relatório.                                                                                                                          |

**Não foram alterados:** nenhum arquivo JavaScript, HTML ou de teste; `.prettierrc.json`, `.prettierignore`, `AUDITORIA-2.0.md`; recursos de `assets/`; backups anteriores; dados do navegador (nenhum armazenamento real foi lido ou usado).

**Inconsistências corrigidas na documentação** (o código não foi alterado para corresponder à documentação):

- O cabeçalho do README ainda descrevia a Etapa 2.0 e a seção "Revisão e testes — Etapa 2.0" apresentava o resultado da Etapa 1.6 (107 testes) como principal. Agora: 142 testes, com contagem por arquivo.
- A tabela de histórias descrevia o dashboard com "seis indicadores" (situação da V1.0); a seção de administração agora descreve os dez atuais (seis originais + quatro da Etapa 1.8).
- A estrutura listada omitia `AUDITORIA-2.0.md`, o backup `antes-revisao-formatacao-2026-11-11.zip` e duas imagens de `assets/`.
- Faltava informar que o envio com fotos fica **bloqueado em todos os novos cadastros** enquanto existir uma pendência sem vínculo.
- Faltava informar que as fotos são guardadas com seus metadados (por exemplo, localização GPS).
- Faltava informar que o nome do CSV usa a data UTC e que, sem internet, não é possível registrar ocorrências.
- A seção "Sugestões para a Versão 2.0" usava "2.0" com outro sentido que o da Etapa 2.0 (auditoria); foi retirada do README (permanece no histórico) e as pendências estão na seção I deste relatório.

---

## D. Organização do código

### D.1 Padrões confirmados

- Os 16 módulos seguem o mesmo padrão: função autoexecutável com `'use strict'` na primeira e segunda linhas; serviços exportam objetos congelados em `window`.
- Dados dinâmicos inseridos com `textContent`/`createElement`; `innerHTML` apenas em `js/app.js` (cabeçalho e rodapé, com conteúdo fixo).
- Nomes, mensagens e comentários em português; mensagens de erro de armazenamento informam a preservação dos dados.
- Finais de linha CRLF em todo o código, conforme `.prettierrc.json`.
- A ordem dos scripts nas dez páginas respeita as dependências (também verificada por `tests/auditoria.test.cjs`).
- Os elementos são localizados principalmente por ID, e cada módulo de página verifica a existência do seu elemento principal antes de agir.

### D.2 Redundâncias apontadas na revisão anterior — situação atual

| #  | Redundância                                  | Situação            | Onde                                                                                                     |
| -- | -------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| 1  | Função `porId` repetida                      | **Permanece** (6×)  | `admin.js:5`, `cidadao-ui.js:4`, `consulta.js:3`, `mapa-geral.js:3`, `minhas-ocorrencias.js:3`, `ocorrencias.js:5` |
| 2  | Preenchimento de `<select>`                  | **Permanece** (3×)  | `ocorrencias.js:43` (`preencherOpcoes`), `admin.js:46` (`preencherOpcoes`, reaproveitada pelo dashboard), `minhas-ocorrencias.js:52` (`opcoes`) |
| 3  | Constantes de status duplicadas              | **Permanece**       | Mapa de classes `classesStatus` em `admin.js:9` e `mapa.js:114`; lista "Recebida + Em análise" em `dashboard.js:37` e `minhas-ocorrencias.js:177`; "Resolvida/Cancelada" em `dashboard.js:17` |
| 4  | Centro padrão do mapa repetido               | **Permanece** (2×)  | `mapa.js:15` e `mapa.js:148` (`[-28.6773, -49.369]`, zoom 14)                                            |
| 5  | Fallback de Web Locks duplicado              | **Permanece** (3×)  | `storage.js:344`, `cidadaos-storage.js:115`, `acompanhamento.js:70`                                     |
| 6  | `inicializar()` e `listar()` semelhantes     | **Permanece**       | `storage.js:349` e `storage.js:352` — corpos idênticos                                                  |
| 7  | Cabeçalho extenso em `js/app.js`             | **Permanece**       | Linhas 25, 29 e 31 (template literals de 542, 319 e 802 caracteres) e rodapé na linha 56 (297)           |

### D.3 Redundâncias e pontos adicionais identificados

| #  | Ponto                                                     | Onde                                                                                                        |
| -- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 8  | Fábrica de elementos repetida (3×)                        | `anexos-ui.js:3` (`elemento`), `minhas-ocorrencias.js:63` (`elemento`), `notificacoes-ui.js:6` (`criar`)    |
| 9  | Conversão de bytes para hexadecimal (2×)                  | `anexos.js:151`, `cidadao-auth.js:13`                                                                       |
| 10 | Expressão de ID hexadecimal de 32 caracteres (7×)         | `storage.js:52,55`, `anexos.js:196,203`, `cidadaos-storage.js:20,29`, `cidadao-auth.js:174`                 |
| 11 | Limite de 5.000 caracteres literal (8×)                   | `storage.js:45,47`, `ocorrencias.js:63,111,112`, `admin.js:132,208,210` (e `maxlength` nos HTML)            |
| 12 | Chave `sgo:adminLogado` literal (3×)                      | `admin.js:6`, `app.js:111`, `storage.js:357`                                                                |
| 13 | Filtro do evento `storage` repetido (6×)                  | `app.js:156`, `consulta.js:90`, `mapa-geral.js:68`, `admin.js:242`, `dashboard.js:410`, `notificacoes-ui.js:178` |
| 14 | Download por link temporário (2×)                         | `app.js:90–100` (JSON) e `dashboard.js:383–396` (CSV)                                                       |
| 15 | Ramo visual nunca executado                               | `app.js:25`, `29` e `51`: o modo "não institucional" (logotipo `marca.svg`, ponto de quebra de 761 px) não é usado — as dez páginas têm `data-page` na lista institucional |
| 16 | Indicador calculado sem elemento                          | `app.js:132` calcula `andamento`, mas `index.html` só tem `data-stat="total"` e `"resolvidas"`              |
| 17 | Nome do CSV com data UTC                                  | `dashboard.js:389` usa `toISOString()`: após 21h no horário de Brasília, o nome mostra o dia seguinte       |

### D.4 Inconsistências de estilo (sem efeito funcional)

- `dashboard.js` e `notificacoes-ui.js` usam concatenação de strings, `e` como nome de evento e várias variáveis num único `let`; os demais módulos usam template literals e `evento`.
- Caminhos nos HTML misturam `./css/…` e `css/…`, às vezes na mesma página (por exemplo, `index.html` usa `css/style.css` e `./css/acompanhamento.css`).
- `index.html` é o único arquivo com BOM UTF-8 (inofensivo: a página declara `utf-8`).
- `consultar.html:132` tem um `<strong></strong>` vazio no aviso acadêmico.
- O texto "Versão 1.0" aparece em `index.html:130`, `nova-ocorrencia.html:277` e `admin/login.html:36`.
- Linhas acima de 100 colunas: as quatro de `app.js` citadas e mensagens de texto longas, que o Prettier não quebra. O Prettier aprova todos os arquivos.

Nenhum desses pontos foi alterado: ou exigem mudança de lógica e dependências (itens 1–14), ou removem código/conteúdo visível (15, 16, `<strong>` vazio, "Versão 1.0"), ou alteram comportamento (17). Os caminhos e o BOM foram mantidos por não trazerem benefício que justifique tocar em dez páginas nesta etapa.

### D.5 CSS

| Achado                                    | Detalhe e evidência                                                                                                                                                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Classes legadas sem uso (24)              | `css/style.css`, regras base nas linhas ~150–490 e repetições nas media queries ~560–770: `.hero`, `.hero-copy`, `.hero-description`, `.hero-actions`, `.hero-note`, `.small-line`, `.city-panel`, `.city-panel-heading`, `.live-dot`, `.city-art`, `.city-caption`, `.city-caption-icon`, `.overview`, `.overview-heading`, `.demo-label`, `.stats`, `.services`, `.service-grid`, `.service-card`, `.service-icon`, `.step-label`, `.card-action`, `.how-it-works`, `.process`. Nenhuma aparece em HTML ou JS (inclusive em textos de templates). Em **todos os nove backups** elas existem somente no CSS. São da landing anterior à identidade da Etapa 1.1. Atenção: `.process-number` e `.overview-map` **estão em uso** e ficam no mesmo trecho. |
| Classes do Leaflet                        | `.leaflet-*` em `style.css` e `publicas.css` não aparecem no código do projeto porque são geradas pela biblioteca. **Estão em uso.**                                                                                                  |
| Variável sem uso                          | `--terracotta` (`landing.css:11`). Não removida (faz parte da paleta aprovada).                                                                                                                                                        |
| Paleta definida duas vezes                | `--ink`, `--muted`, `--primary`, `--dark`, `--paper`, `--white`, `--line` em `style.css` (`:root`) e em `landing.css` (`:is(.landing-page, .public-page, .admin-page)`), com valores diferentes. Como as dez páginas usam uma dessas classes no `<body>`, os valores efetivos são os de `landing.css`. `--accent` e `--radius` são redefinidos em `publicas.css`. |
| Mesmo seletor em dois arquivos            | `.admin-page .admin-filters` (`admin.css` e `dashboard.css`, inclusive em `@media (max-width: 600px)`) e `.citizen-account` (`conta.css` e `acompanhamento.css`). O segundo arquivo complementa o primeiro pela ordem de carregamento. |
| Seletores repetidos no mesmo arquivo      | Nenhum, nos nove arquivos.                                                                                                                                                                                                             |
| Pontos de quebra                          | 15 valores diferentes entre os arquivos (380, 450, 480, 500, 600, 760, 800, 850, 900, 1000, 1050, 1100, 1150 px e mínimos de 1450 e 1600 px). `style.css` usa 760/1050 da identidade anterior; os arquivos novos usam 500/800/1100. |
| `!important`                              | 3 usos, todos justificáveis: `[hidden]` e `prefers-reduced-motion`.                                                                                                                                                                    |
| Badges de status                          | Dois mecanismos (classe `status-*` e atributo `data-status`) cobertos pela mesma regra em `style.css:1270–1290`. Consistente.                                                                                                         |

Nenhuma regra CSS foi consolidada ou removida: qualquer consolidação da paleta ou das media queries altera a cascata e precisa de verificação visual.

### D.6 Recursos (`assets/`)

| Arquivo                                                   | Tamanho     | Dimensões   | Referências                                                     | Situação                                   |
| --------------------------------------------------------- | ----------: | ----------- | --------------------------------------------------------------- | ------------------------------------------ |
| `marca.svg`                                               | 319 B       | 48×48       | Favicon das 10 páginas; `app.js:25` (ramo não usado)            | Em uso                                     |
| `mapa-landing.svg`                                        | 2,5 KB      | 600×400     | `index.html`                                                    | Em uso                                     |
| `01_reportar_problemas.png`                               | 51 KB       | 352×303     | `index.html` (exibida em 352×303)                               | Em uso, tamanho adequado                   |
| `02_acompanhar_andamento.png`                             | 27 KB       | 366×284     | `index.html` (366×284)                                          | Em uso, tamanho adequado                   |
| `03_mapa_ocorrencias.png`                                 | 91 KB       | 425×305     | `index.html` (425×305)                                          | Em uso, tamanho adequado                   |
| `cidade.svg`                                              | 3,1 KB      | 600×390     | Apenas na lista de estrutura do README anterior                 | **Sem uso** — candidato à remoção          |
| `Imagem do ChatGPT 10 de nov. de 2026, 13_27_57-1.png`    | 1,85 MB     | 1672×941    | Nenhuma (nem na documentação)                                   | **Sem uso** — referência visual do mapa    |
| `Imagem do ChatGPT 10 de nov. de 2026, 13_27_58-2.png`    | 1,27 MB     | 1672×941    | Nenhuma (nem na documentação)                                   | **Sem uso** — referência visual da marca SOU |

Evidências: busca do nome em todos os HTML, CSS, JS, testes e documentos; conferência de caminhos construídos por scripts (somente `app.js` monta um caminho de asset, para `marca.svg`) e de `url()` no CSS (nenhum asset local); nenhum backup desde 11/11/2026 referencia esses três arquivos em HTML, CSS ou JS. As duas imagens grandes são conceitos visuais (um mapa ilustrado com marcadores e a marca "SOU — Sistema de Ocorrências Urbanas" com brasão) que serviram de referência de design e respondem por 3,1 MB dos 3,3 MB da pasta. Como `assets/` está no `.prettierignore` e é publicada com o site, a sugestão é movê-las para uma pasta de documentação ou removê-las, **após decisão do grupo**. Nenhum arquivo foi excluído.

---

## E. Formatação

| Item                    | Resultado                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Configuração            | `.prettierrc.json`: 100 colunas, 2 espaços, `;`, aspas simples no JS/duplas no CSS, sem vírgula final, `arrowParens: avoid`, CRLF |
| Arquivos ignorados      | `.prettierignore`: `backups/`, `assets/`, `node_modules/`, `*.min.js`, `*.min.css`, `*.md`                          |
| Ferramenta              | Prettier 3.6.2, já presente no cache do npm desta máquina; **nada foi instalado** no projeto                       |
| Antes                   | `prettier --check .`: 2 arquivos fora do padrão (`css/admin.css`, `css/landing.css`)                               |
| Depois                  | `prettier --check .`: **todos os arquivos conformes**                                                              |
| Natureza da mudança     | Somente quebra de linha e recuo; os dois arquivos são idênticos aos originais quando se ignoram espaços em branco  |
| Finais de linha         | CRLF em todos os arquivos de código e configuração; `.md` em LF (fora do Prettier). Os novos `.md` seguem LF       |
| HTML                    | Indentação, hierarquia e quebra de atributos já seguiam o Prettier; IDs, classes e atributos não foram tocados     |

A conformidade com o Prettier **não foi usada como prova de equivalência de comportamento**. A equivalência das alterações em CSS foi demonstrada pela comparação sem espaços e pelo `diff` (duas linhas), e confirmada pelos testes.

---

## F. Testes

### F.1 Resultados

| Momento                       | Comando                                                                 | Testes | Aprovados | Falhas | Ignorados |
| ----------------------------- | ----------------------------------------------------------------------- | -----: | --------: | -----: | --------: |
| Início da Etapa 2.1           | `node --test --test-reporter=spec tests/storage.test.cjs … tests/auditoria.test.cjs` |    142 |       142 |      0 |         0 |
| Conferência do comando curto  | `node --test` (Node 22.20.0)                                            |    142 |       142 |      0 |         0 |
| Final da Etapa 2.1            | mesmo comando completo                                                  |    142 |       142 |      0 |         0 |

A lista de nomes dos 142 testes é idêntica antes e depois. Contagem por arquivo: `storage` 26, `cadastro` 53, `cidadaos` 39, `anexos` 14, `dashboard` 7, `auditoria` 3. Os testes usam somente módulos nativos do Node e substitutos em memória para DOM, Leaflet, armazenamentos e IndexedDB.

### F.2 Fotografias sem vínculo comprovado

Comportamento conferido no código (`js/anexos.js:182–247`, `js/storage.js:422–457`, `js/ocorrencias.js:20–26`):

- A reconciliação valida todos os lotes antes de escrever e **nunca apaga Blobs**; só remove registros do diário quando a ocorrência referencia e comprova todas as fotos.
- **Não há exclusão silenciosa.** A única exclusão de fotos é o descarte do lote recém-criado que comprovadamente não foi associado (falha da própria tentativa).
- A mensagem exibida é clara quanto à preservação e à alternativa ("…preservados para revisão; você pode registrar sem fotografias."), mas **não explica a causa nem como resolver**.
- Efeito colateral importante: com uma pendência sem referência, **todo** envio com fotos posterior na mesma origem é recusado. Agora está descrito no README (seção J) e na documentação técnica (5.3).

Testes que verificam a preservação (todos aprovados):

| Teste                                                                                                  | Verifica                                                                       |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `anexos: limpeza que falha preserva preparação e fotos confirmadas para revisão`                       | Blobs e diário mantidos, localStorage inalterado, erro com "preservados"        |
| `anexos: interrupção antes do localStorage preserva preparação; depois do commit conserva fotos`       | Preparação sem referência mantida; lote com referência confirmado              |
| `anexos: referências inválidas não são sobrescritas e base inconsistente impede limpeza pendente`      | Base inválida bloqueia reconciliação sem escrever                              |
| `Auditoria 2.0: diário inconsistente não pode excluir fotos de outra ocorrência nem lotes anteriores`  | Nenhuma foto excluída com diário adulterado                                    |
| `Auditoria 2.0: Blobs órfãos sem diário são preservados na recuperação`                                | Fotos sem diário mantidas                                                      |
| `Auditoria 2.0: pendência confirmada com Blob ausente ou vínculo adulterado não é apagada`             | Diário mantido e localStorage inalterado em três falhas                        |
| `Auditoria 2.0: preparação sem referência mostra aviso no cadastro e permite seguir sem fotos`         | Mensagem na tela e cadastro sem fotos concluído, foto preservada               |

Os dois primeiros correspondem, pelo conteúdo, aos testes da Etapa 1.6 cujas expectativas a Auditoria 2.0 mudou de "exclusão" para "retenção + erro explícito". As verificações continuam fortes: contam Blobs e registros do diário e comparam o texto do localStorage.

**Lacuna encontrada:** nenhum teste verifica diretamente que, com uma base **válida** e uma pendência sem referência, um **novo envio com fotos** é recusado. O único caso semelhante (`referências inválidas…`) falha por base inválida. O comportamento decorre do código (`criar` → `reconciliar`), mas deveria ter teste próprio (recomendação I.9).

### F.3 Cobertura das funcionalidades principais

Pelos nomes e pela execução, a suíte cobre: repositório, protocolos e concorrência; cadastro, consulta e mapas (com Leaflet simulado); contas, Web Crypto real, sessões e Meu Painel; histórico e notificações; fotografias e recuperação; dashboard, filtros, ordenação, paginação e CSV (inclusive leitura de volta do arquivo); compilação dos scripts, recursos locais, ordem de carregamento e contraste das cores fixas. **Não cobre** renderização real, layout responsivo, console, tiles reais, decodificação real de imagens, IndexedDB real nem abertura no Excel.

### F.4 Verificações manuais

Nesta sessão **não havia ferramenta de navegador** disponível. Todas as verificações manuais listadas pela Auditoria 2.0 **permanecem pendentes**:

- [ ] Dez páginas em 1920, 1366, 768 e 390 px
- [ ] Console do navegador nos fluxos principais
- [ ] Interações autenticadas reais (cidadão e administração, duas contas, visitante)
- [ ] Carregamento real dos mapas (tiles, zoom, seleção, popups)
- [ ] Galerias de fotografias com arquivos reais e persistência após recarga
- [ ] Histórico e notificações em uso real
- [ ] Abertura do CSV no Excel em português
- [ ] Teclado, leitor de tela e contraste nos estados renderizados
- [ ] Várias abas e falta de espaço, em perfil descartável

---

## G. Documentação

| Arquivo                   | Situação     | Conteúdo                                                                                                                   |
| ------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `README.md`               | Reescrito    | A. Apresentação · B. Tecnologias · C. Estrutura · D. Instalação · E. Área pública · F. Contas · G. Administração · H. Armazenamento · I. Testes · J. Limitações · roteiro · documentos · histórico |
| `DOCUMENTACAO-TECNICA.md` | Novo         | Arquitetura, módulos e dependências, ordem dos scripts, modelo de dados, fluxos, fotografias, sessões, histórico e notificações, indicadores, concorrência, atualização entre abas, mapas, convenções |
| `HISTORICO-ETAPAS.md`     | Novo         | README das etapas 1.0 a 2.0, preservado integralmente                                                                      |
| `REVISAO-FINAL-2.1.md`    | Novo         | Este relatório                                                                                                             |
| `AUDITORIA-2.0.md`        | Inalterado   | —                                                                                                                          |

**Consistência entre documentação e código** (verificada):

- Todos os links relativos e âncoras dos três documentos apontam para arquivos e seções existentes (conferência automatizada).
- Todos os caminhos citados em código (`js/…`, `css/…`, `tests/…`, `admin/…`, `backups/…`) existem: 43 no README e 28 na documentação técnica. As únicas exceções são intencionais: `package.json` (citado para dizer que não existe) e os nomes dos arquivos baixados pelo usuário.
- Os dois comandos de teste documentados foram executados.
- Chaves de armazenamento, nomes de banco e de object stores, limites, credenciais, parâmetros PBKDF2, eventos e globais foram conferidos no código.
- Dados de exemplo identificados como fictícios; o sistema não é apresentado como seguro para produção.

---

## H. Limitações

Problemas conhecidos e riscos da arquitetura demonstrativa (detalhes no README, seção J):

| Risco                                                         | Impacto na apresentação                         | Natureza                         |
| ------------------------------------------------------------- | ----------------------------------------------- | -------------------------------- |
| Credenciais administrativas fixas no cliente                  | Nenhum (esperado em demonstração)               | Arquitetural                     |
| Sessões forjáveis pelo console                                | Nenhum                                          | Arquitetural                     |
| Credenciais derivadas e salts legíveis no localStorage        | Nenhum                                          | Arquitetural                     |
| Protocolos sequenciais e consulta pública completa            | Nenhum, com dados fictícios                     | Arquitetural                     |
| Fotos com metadados originais (EXIF/GPS) na consulta pública  | Evitar fotos pessoais                           | Privacidade                      |
| Dados restritos ao navegador/origem, sem sincronização        | Usar sempre o mesmo endereço e navegador        | Arquitetural                     |
| Sem transação conjunta localStorage + IndexedDB               | Pendência pode bloquear envios com fotos        | Arquitetural                     |
| Pendências de fotos sem ferramenta de revisão                 | Envios com fotos bloqueados na origem afetada   | **Funcional (Codex)**            |
| Mapas dependem de internet (unpkg e OpenStreetMap)            | Sem internet, não há como registrar ocorrências | Dependência externa              |
| Relógio local define datas e ano do protocolo                 | Baixo                                           | Arquitetural                     |
| Concorrência entre abas depende de Web Locks                  | Baixo em navegadores atuais                     | Compatibilidade                  |
| Nenhuma verificação em navegador real                         | **Risco de defeito visual não detectado**       | Processo                         |

---

## I. Recomendações para o Codex

Itens que exigem programação e, portanto, não foram executados nesta etapa. Ordenados por prioridade.

**Alta**

1. **Procedimento de revisão das pendências de fotografias.** Listar lotes de `pendencias` e Blobs sem referência, permitir exportá-los e, só com confirmação explícita, descartá-los — mantendo a política de não excluir automaticamente. Hoje uma pendência bloqueia todos os envios com fotos na origem afetada.
2. **Mensagem do bloqueio de fotos:** explicar a causa e o caminho de resolução (ou a quem recorrer), além da alternativa de registrar sem fotos.

**Média**

3. **Rótulo de versão:** definir com o grupo se as telas devem continuar exibindo "Versão 1.0" (`index.html:130`, `nova-ocorrencia.html:277`, `admin/login.html:36`).
4. **Nome do CSV** com a data local em vez de UTC (`dashboard.js:389`).
5. **Código sem uso em `app.js`:** remover o ramo visual não institucional e o cálculo de `andamento`, ou acrescentar o elemento correspondente na página inicial.
6. **Módulo utilitário compartilhado** (`porId`, fábrica de elementos, preenchimento de `<select>`, fallback de Web Locks, bytes→hex), carregado antes dos demais. Exige alterar a ordem dos scripts nas dez páginas e os testes de ordem; fazer como refatoração isolada, com a suíte completa antes e depois.
7. **Centralizar constantes** em `SGO`: classes de status, grupos "aguardando" e "finalizados", limite de 5.000 caracteres, centro do mapa e chave da sessão administrativa.
8. **`storage.js`:** fazer `inicializar()` delegar a `listar()` (ou documentar uma diferença intencional) e dividir a montagem do cabeçalho de `app.js` em funções menores.
9. **Testes:** acrescentar um teste explícito de recusa de novo envio com fotos quando houver pendência sem referência numa base válida; consolidar os simuladores de DOM/IndexedDB (`tests/cadastro.test.cjs` tem 1.943 linhas), como já recomendado na Auditoria 2.0.

**Baixa** (organizacionais; podem ser feitas com aprovação do grupo e verificação visual)

10. Remover o bloco CSS legado de `style.css` (seção D.5), preservando `.process-number` e `.overview-map`.
11. Consolidar a paleta (`style.css` × `landing.css`) e decidir sobre `--terracotta` — sensível à cascata.
12. Retirar de `assets/` as duas imagens de referência (3,1 MB) e `cidade.svg`.
13. Padronizar prefixos `./` nos caminhos dos HTML, remover o BOM de `index.html` e o `<strong>` vazio de `consultar.html`.
14. Padronizar template literals e o nome `evento` em `dashboard.js` e `notificacoes-ui.js`.

**Fora do escopo atual** (exigem decisão de arquitetura): backend com autenticação real; identificadores públicos não sequenciais; remoção opcional de metadados das fotos; sincronização e backup dos dados, inclusive das fotografias.

---

## J. Estado final

**O código está estável, formatado, documentado e com 142 testes aprovados. A preparação para a apresentação acadêmica está condicionada às verificações manuais em navegador real, que continuam pendentes.** Esta etapa não declara homologação visual.

Antes da apresentação, recomenda-se:

1. Executar o [roteiro do README](README.md#roteiro-sugerido-para-a-apresentação) em um **perfil de navegador dedicado**, pelo Live Server, **com internet**.
2. Conferir as dez páginas em 1920, 1366, 768 e 390 px e o console durante o roteiro.
3. Testar com fotografias reais e abrir o CSV exportado no Excel.
4. Não limpar os dados do site no perfil da apresentação e não usar dados pessoais.
5. Se aparecer a mensagem de fotografias pendentes, registrar sem fotos ou usar outro perfil; não apagar itens do IndexedDB manualmente durante a apresentação.

Backup desta etapa: `backups/antes-etapa-2.1-2026-11-16.zip`. Os nove backups (oito anteriores e este) estão íntegros; nenhum anterior foi sobrescrito.
