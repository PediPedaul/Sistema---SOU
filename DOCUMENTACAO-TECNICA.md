# Documentação técnica — SOU

Referência de arquitetura, dados e fluxos do Sistema de Gestão de Ocorrências Urbanas, conferida no código da Etapa 2.1 e nas correções finais de fotografias pendentes (16/11/2026). Instalação, uso e limitações gerais estão no [README.md](README.md); este documento descreve **como** o sistema funciona internamente.

**Sumário:** [1. Arquitetura](#1-arquitetura) · [2. Módulos e dependências](#2-módulos-e-dependências) · [3. Modelo de dados](#3-modelo-de-dados) · [4. Fluxos de dados](#4-fluxos-de-dados) · [5. Imagens](#5-armazenamento-das-imagens) · [6. Sessões](#6-sessões) · [7. Histórico e notificações](#7-histórico-e-notificações) · [8. Indicadores e relatórios](#8-indicadores-e-relatórios) · [9. Integridade e concorrência](#9-integridade-e-concorrência) · [10. Atualização entre abas](#10-atualização-entre-abas-e-ciclo-de-vida) · [11. Mapas](#11-mapas) · [12. Convenções de código](#12-convenções-de-código) · [13. Limitações arquiteturais](#13-limitações-arquiteturais)

---

## 1. Arquitetura

- **Aplicação estática de várias páginas.** Dez arquivos HTML; não há roteador, servidor de aplicação, compilação ou empacotador.
- **Módulos em IIFE.** Cada arquivo de `js/` é uma função autoexecutável com `'use strict'`. Módulos de serviço publicam um objeto congelado (`Object.freeze`) em `window`; módulos de página apenas registram eventos.
- **Carregamento por `defer`.** Os scripts são executados na ordem em que aparecem no `<head>`, depois do parsing do HTML. A ordem é parte do contrato (seção 2.3) e é parcialmente verificada por `tests/auditoria.test.cjs`.
- **Persistência no navegador.** localStorage (dados estruturados), sessionStorage (sessões) e IndexedDB (fotografias). Não há rede além do Leaflet e das imagens do mapa.
- **Repositório assíncrono.** `SGO.repositorio` retorna Promises mesmo com localStorage síncrono. Os comentários do código indicam a intenção de trocar o adaptador local por um serviço remoto mantendo as chamadas das telas.
- **Contexto da página por atributos do `<body>`:**

| Atributo       | Valores                                                                        | Lido por                                     |
| -------------- | ------------------------------------------------------------------------------ | -------------------------------------------- |
| `data-page`    | `inicio`, `nova`, `consulta`, `mapa`, `conta`, `painel`, `admin`               | `app.js` (menu ativo e área do cidadão)      |
| `data-root`    | `.` (raiz) ou `..` (`admin/`)                                                  | `app.js`, `notificacoes-ui.js` (links)       |
| `data-conta`   | `cadastro`, `login`                                                            | `app.js`, `cidadao-ui.js`                    |
| `data-admin`   | `login`, `dashboard`, `ocorrencia`                                             | `admin.js`                                   |

Cabeçalho e rodapé não estão no HTML: `app.js` os gera dentro de `[data-header]` e `[data-footer]`. A área do cidadão (Entrar, Olá, Meu Painel, sino, Sair) é gerada em todas as páginas exceto as administrativas.

---

## 2. Módulos e dependências

### 2.1 Serviços (publicam um objeto global)

| Global              | Arquivo                  | Principais membros                                                                                                     |
| ------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `SGO`               | `js/storage.js`          | `repositorio`, `TIPOS`, `GRAVIDADES`, `STATUS`, `CHAVE`, `obterIntegridade()`                                          |
| `SGOCidadaos`       | `js/cidadaos-storage.js` | `repositorio` (`buscarPorEmail`, `buscarPorId`, `inserir`), `CHAVE`, `PARAMETROS`, normalizadores, `emailValido`        |
| `SGOCidadaoAuth`    | `js/cidadao-auth.js`     | `cadastrar`, `entrar`, `obterSessao`, `sair`, `validarCadastro`, `verificarDisponibilidade`, `CHAVE_SESSAO`             |
| `SGOAcompanhamento` | `js/acompanhamento.js`   | `listar` (notificações), `marcar`, `resumo`, `exibirHistorico`, `CHAVE`                                                |
| `SGOAnexos`         | `js/anexos.js`           | Validação de arquivos, `preparar`, `verificarLote`, `finalizar`, `reconciliar`, `listar`, `listarPendentes`, `copiarPendente`, `descartarPendente` |
| `SGOAnexosUI`       | `js/anexos-ui.js`        | `criarSeletor`, `criarGaleria`                                                                                         |
| `SGOMapa`           | `js/mapa.js`             | `criarSeletor`, `criarGeral`                                                                                           |
| `SGODashboard`      | `js/dashboard.js`        | `analisar`, `selecionar`, `paginar`, `exportarCsv`, `celulaCsv`, `idade`, `antiga`, `iniciar`, `DIAS_PENDENCIA`        |

### 2.2 Módulos de página

| Arquivo                    | Ativa quando existe                              | Usa                                                              |
| -------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| `js/app.js`                | sempre                                           | `SGO`                                                            |
| `js/cidadao-ui.js`         | `#cidadao-acesso` (cabeçalho) / `#conta-form`    | `SGOCidadaoAuth`, `SGOCidadaos`                                  |
| `js/notificacoes-ui.js`    | `#cidadao-notificacoes`                          | `SGOAcompanhamento`, `SGOCidadaoAuth`, `SGOCidadaos`, `SGO`      |
| `js/ocorrencias.js`        | `#form-ocorrencia`                               | `SGO`, `SGOMapa`, `SGOAnexos`\*, `SGOAnexosUI`\*                 |
| `js/consulta.js`           | `#form-consulta`                                 | `SGO`, `SGOAnexosUI`\*, `SGOAcompanhamento`\*                    |
| `js/mapa-geral.js`         | `#mapa-geral`                                    | `SGO`, `SGOMapa`                                                 |
| `js/minhas-ocorrencias.js` | `#painel-conteudo`                               | `SGO`, `SGOCidadaoAuth`, `SGOCidadaos`                           |
| `js/admin.js`              | `body[data-admin]`                               | `SGO`, `SGODashboard`, `SGOMapa`, `SGOAnexosUI`\*, `SGOAcompanhamento`\* |
| `js/anexos-recuperacao.js` | `#recuperacao-fotos` no dashboard administrativo | `SGO.repositorio` (operações administrativas de fotografias pendentes) |

\* Uso opcional (`?.`): a página funciona sem o módulo, sem o recurso correspondente.

`js/storage.js` também consulta, em tempo de execução e de forma opcional, `SGOCidadaoAuth` (proprietário da ocorrência) e `SGOAnexos` (fotografias).

### 2.3 Ordem de carregamento

Dependências obrigatórias de ordem (as cinco primeiras linhas são verificadas por `tests/auditoria.test.cjs`; a do Leaflet, não):

```text
storage.js ─► app.js
cidadaos-storage.js ─► cidadao-auth.js ─► cidadao-ui.js
acompanhamento.js ─► notificacoes-ui.js
anexos.js ─► anexos-ui.js
dashboard.js ─► admin.js            (somente em admin/dashboard.html)
anexos.js ─► anexos-recuperacao.js   (após admin.js, somente no dashboard)
Leaflet ─► mapa.js ─► ocorrencias.js / mapa-geral.js / admin.js
```

Scripts por página (além de `storage.js` e `app.js`, presentes em todas):

| Página                    | Scripts adicionais, na ordem                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `index.html`, `cadastro.html`, `login.html` | `cidadaos-storage`, `cidadao-auth`, `acompanhamento`, `cidadao-ui`, `notificacoes-ui`        |
| `minhas-ocorrencias.html` | mesmos acima + `minhas-ocorrencias`                                                                          |
| `consultar.html`          | mesmos acima + `anexos`, `anexos-ui`, `consulta`                                                             |
| `mapa.html`               | Leaflet + mesmos acima + `mapa`, `mapa-geral`                                                                |
| `nova-ocorrencia.html`    | Leaflet + mesmos acima + `mapa`, `anexos`, `anexos-ui`, `ocorrencias`                                        |
| `admin/login.html`        | `admin`                                                                                                      |
| `admin/dashboard.html`    | `dashboard`, `admin`, `anexos`, `anexos-recuperacao` |
| `admin/ocorrencia.html`   | Leaflet + `mapa`, `anexos`, `anexos-ui`, `acompanhamento`, `admin`                                           |

As páginas administrativas não carregam os módulos de contas: a administração não depende da sessão cidadã.

---

## 3. Modelo de dados

### 3.1 Base de ocorrências — localStorage `sgo:ocorrencias:v1`

```json
{
  "versao": 1,
  "sequencias": { "2026": 9 },
  "ocorrencias": [ { "…": "registros" } ]
}
```

- `versao` deve ser `1`.
- `sequencias` (opcional): maior número de protocolo já emitido por ano (`"AAAA"` → inteiro ≥ 0). É recalculado a cada gravação a partir dos protocolos existentes, sem regredir.

**Ocorrência** (regras de `validarOcorrencia` em `js/storage.js`):

| Campo             | Tipo e restrição                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `id`              | string não vazia. Novas ocorrências usam o próprio protocolo; os exemplos usam `demo-AAAA-N`          |
| `protocolo`       | `OC-AAAA-NNNN` (quatro ou mais dígitos, número ≥ 1); único na base                                   |
| `tipo`            | um de `SGO.TIPOS` (7 valores)                                                                        |
| `gravidade`       | um de `SGO.GRAVIDADES`: Baixa, Média, Alta, Urgente                                                  |
| `status`          | um de `SGO.STATUS`: Recebida, Em análise, Em andamento, Resolvida, Cancelada                         |
| `descricao`       | string não vazia após `trim`, até 5.000 caracteres                                                   |
| `resposta`        | string (pode ser vazia), até 5.000 caracteres                                                        |
| `latitude`        | número finito, \|valor\| ≤ 90                                                                         |
| `longitude`       | número finito, \|valor\| ≤ 180                                                                        |
| `dataCriacao`     | data ISO 8601 válida                                                                                 |
| `dataAtualizacao` | data ISO 8601 válida, **não anterior** a `dataCriacao`                                               |
| `usuarioId`       | opcional: `null` (visitante) ou 32 caracteres hexadecimais (conta)                                   |
| `anexosIds`       | opcional: até 3 IDs únicos de 32 caracteres hexadecimais                                             |
| `historico`       | opcional: lista de eventos (seção 7)                                                                 |

Registros anteriores às etapas 1.5, 1.6 e 1.7 continuam válidos sem `usuarioId`, `anexosIds` e `historico`.

### 3.2 Contas — localStorage `sgo:cidadaos:v1`

```json
{ "versao": 1, "cidadaos": [ { "…": "contas" } ] }
```

| Campo                | Restrição                                                                   |
| -------------------- | --------------------------------------------------------------------------- |
| `id`                 | 32 hex (16 bytes aleatórios)                                                |
| `nome`               | até 120 caracteres, sem espaços externos ou repetidos                       |
| `email`              | até 254 caracteres, minúsculo, formato validado; único                      |
| `salt`               | 32 hex (16 bytes aleatórios, individual)                                    |
| `credencialDerivada` | 64 hex (256 bits de PBKDF2)                                                 |
| `algoritmo`, `hash`, `iteracoes` | exatamente `"PBKDF2"`, `"SHA-256"`, `600000`                    |
| `dataCriacao`        | data ISO 8601                                                               |

A base só é criada ao salvar a primeira conta válida. Senha e confirmação nunca são gravadas.

### 3.3 Demais chaves

| Armazenamento  | Chave                                     | Formato                                       |
| -------------- | ----------------------------------------- | --------------------------------------------- |
| localStorage   | `sgo:notificacoes-lidas:v1:<idDaConta>`   | `{ "versao": 1, "eventos": ["<idEvento>", …] }` |
| sessionStorage | `sgo:cidadaoSessao:v1`                    | `{ "cidadaoId": "<32 hex>" }`                 |
| sessionStorage | `sgo:adminLogado`                         | `"true"`                                      |

### 3.4 Fotografias — IndexedDB `sgo:anexos:v1`, versão 1

| Object store  | Chave (`keyPath`) | Registro                                                                                  | Índice         |
| ------------- | ----------------- | ----------------------------------------------------------------------------------------- | -------------- |
| `fotografias` | `id`              | `{ id, ocorrenciaId, nomeArquivo, tipoMime, tamanho, dataCriacao, blob }`                 | `ocorrenciaId` |
| `pendencias`  | `id`              | `{ id, ocorrenciaId, anexosIds }` — diário de um lote ainda não confirmado                |                |

`id` das fotos e dos lotes: 32 hex aleatórios. `dataCriacao` da foto é a da ocorrência. `blob` é o `File` original selecionado.

### 3.5 Dados de demonstração

`criarDemonstracao()` gera oito ocorrências fictícias (região de Criciúma/SC), com protocolos `OC-<ano atual>-0001` a `0008`, os cinco status representados, datas de criação escalonadas até o dia atual (sem recuar antes do dia 1º do mês corrente) e `dataAtualizacao` igual ao instante de criação da base. Isso acontece **somente** quando a chave `sgo:ocorrencias:v1` não existe.

---

## 4. Fluxos de dados

### 4.1 Cadastro sem fotografias

```text
ocorrencias.js ─ valida campos na tela
      │
      ▼
SGO.repositorio.criar(dados)            [Web Lock "sgo:ocorrencias:v1"]
  1. lê a sessão cidadã → usuarioId (ou null)   ← nunca vem do formulário
  2. lê e valida a base inteira (sem leitura parcial)
  3. protocolo = OC-<ano local>-<sequencias[ano] + 1>
  4. monta o registro (status Recebida, resposta "", datas = agora) e valida
  5. grava a base (recalcula sequencias)
      │
      ▼
tela de sucesso com protocolo e data
```

### 4.2 Cadastro com fotografias

Ordem implementada em `criar()` (dentro da mesma Web Lock):

1. Exige `SGOAnexos` e Web Locks; caso contrário, recusa com mensagem (o cadastro sem fotos continua possível).
2. Monta e valida o registro como em 4.1.
3. `SGOAnexos.preparar(registro, arquivos)` — valida os arquivos e grava, em **uma** transação IndexedDB (`durability: 'strict'`), as fotos e o lote em `pendencias`, com IDs aleatórios novos. Não reconcilia lotes antigos como pré-condição.
4. `SGOAnexos.verificarLote(lote)` relê **somente** o diário e os Blobs deste envio, confere IDs, proprietário, MIME, tamanho, assinatura e decodificação. Qualquer falha impede a gravação e gera mensagem específica de associação não confirmada.
5. Confere se o texto da base no localStorage e a conta ativa não mudaram durante a espera; se mudaram, desfaz o lote.
6. Grava a ocorrência com `anexosIds` no localStorage.
7. `finalizar(lote)` remove o lote de `pendencias`. Se só essa remoção falhar, o cadastro continua concluído (a reconciliação seguinte confirma o lote).

Se o passo 4, 5 ou 6 falhar, o rollback imediato pode remover **somente** o lote recém-criado e comprovadamente não referenciado. Uma releitura completa da base ocorre dentro da transação antes das exclusões: base inválida ou referência surgida durante a espera impede o rollback e preserva os arquivos. Se a limpeza falhar, o lote permanece em `pendencias` para revisão (seção 5.3). Não há limpeza automática de Blobs de tentativas anteriores. Os campos e fotos selecionadas do formulário são mantidos para revisão ou nova tentativa.

Depois de `gravarBase()` concluir a escrita síncrona no localStorage, somente uma falha em remover o diário não transforma o cadastro confirmado em erro; isso evita induzir duplicação. Continua não existindo transação conjunta entre os dois armazenamentos.

### 4.3 Consulta pública

`consulta.js` normaliza o texto (remove espaços, maiúsculas) → `buscarPorProtocolo` (leitura parcial permitida) → preenche os campos via `textContent` → `SGOAcompanhamento.exibirHistorico` → `galeria.carregar(registro)`. Uma versão incremental (`versaoBusca`) descarta respostas de buscas antigas.

### 4.4 Atendimento administrativo

```text
admin.js (ocorrencia) ─ buscarPorId(id) → exibe e guarda o registro lido
      │  o usuário altera status/resposta
      ▼
SGO.repositorio.atualizar(id, { status, resposta }, registroLido)   [Web Lock]
  1. relê a base; se dataAtualizacao, status ou resposta diferem de registroLido → recusa
  2. aplica somente status e resposta
  3. dataAtualizacao = max(agora, anterior + 1 ms)
  4. se status ou resposta mudaram → acrescenta UM evento ao historico
  5. valida o registro e grava a base
```

### 4.5 Meu Painel

`minhas-ocorrencias.js` → `SGO.repositorio.listarDoCidadao()`, que confere a sessão **antes e depois** da leitura e filtra por `usuarioId`. Indicadores são calculados sobre todos os registros da conta; filtros atuam só na lista. Cartões sem mudança reutilizam os mesmos elementos DOM (assinatura JSON por registro), preservando foco e rolagem.

### 4.6 Página inicial

`app.js` chama `SGO.repositorio.inicializar()` (que cria a demonstração se a chave não existir) e preenche os elementos `[data-stat]` (`total`, `resolvidas`).

---

## 5. Armazenamento das imagens

### 5.1 Validação (`js/anexos.js`)

1. **Limites:** até 3 arquivos; tipo declarado `image/jpeg`, `image/png` ou `image/webp`; até 5 MiB por arquivo (`5 × 1024²`) e 15 MiB no conjunto.
2. **Duplicidade:** chave `[nome, tamanho, tipo, lastModified]`.
3. **Assinatura dos bytes:** PNG (`89 50 4E 47 0D 0A 1A 0A`), JPEG (`FF D8 FF`), WebP (`RIFF....WEBP`), coerente com o tipo declarado.
4. **Decodificação:** `Image.decode()` com dimensões não nulas. Arquivos aprovados ficam num `WeakSet` para não serem decodificados novamente.

### 5.2 Leitura

`SGOAnexos.listar(ocorrencia)` lê **somente** os IDs de `anexosIds` (no máximo três) e confere vínculo, tipo e tamanho de cada foto; qualquer divergência gera erro próprio, sem afetar os dados da ocorrência. Ocorrências sem fotos não abrem o IndexedDB. A galeria cria URLs `blob:` e as revoga ao trocar de registro ou sair da página.

### 5.3 Reconciliação e pendências

`reconciliar(ocorrências)` é executada sob a Web Lock das ocorrências ao abrir o cadastro; **não é mais pré-condição para um envio independente**:

1. Lê todos os lotes de `pendencias`.
2. Para **cada** lote, antes de qualquer escrita, exige: formato válido; IDs não repetidos entre lotes; uma ocorrência existente com o mesmo `id`; todos os IDs do lote presentes em `anexosIds` dessa ocorrência; nenhum ID referenciado por outra ocorrência; fotos existentes, vinculadas, com tipo e tamanho coerentes.
3. Só se **todos** os lotes passarem, remove os registros de `pendencias` (as fotos permanecem).
4. Se qualquer lote falhar, lança _"Há fotografias pendentes ou um diário de anexos inconsistente…"_ e **nada é escrito ou apagado**.

Antes desta correção, uma pendência sem comprovação fazia a reconciliação global falhar antes de cada novo envio com fotos. Agora o aviso é informativo: os arquivos antigos ficam preservados e o envio atual confirma apenas seu próprio lote. Um protocolo que volte a ser candidato após uma interrupção nunca recebe automaticamente os IDs das fotos antigas.

### 5.4 Recuperação individual de arquivos sem referência

O dashboard carrega `anexos-recuperacao.js` e reutiliza os componentes visuais existentes em uma seção recolhível. O botão **Verificar pendências** chama `SGO.repositorio.listarFotografiasPendentes()`. Não há varredura periódica nem carregamento de galeria.

- As três operações do repositório (`listarFotografiasPendentes`, `copiarFotografiaPendente`, `descartarFotografiaPendente`) exigem a sessão administrativa demonstrativa, Web Locks e leitura **integralmente válida** da base. Usam o mesmo lock `sgo:ocorrencias:v1` do cadastro. Um envio ativo não pode ser confundido com arquivo recuperável.
- A listagem percorre `fotografias` com cursor, incluindo arquivos sem diário, e retorna somente ID, nome e tamanho de arquivos sem qualquer referência em `anexosIds`. Não retorna Blobs ou ocorrência de origem à lista. A base é relida depois da espera antes de devolver metadados.
- A cópia lê somente o ID solicitado, revalida Blob/formato, sessão e ausência de referências antes/depois das esperas. A interface solicita download com extensão coerente e ID individual, sem excluir/alterar o original; revoga URLs temporárias após o clique ou ao sair da página. Download solicitado não significa download concluído.
- O descarte só ocorre depois da confirmação explícita contendo o nome e ID selecionados; a API exige o mesmo ID como confirmação. Imediatamente antes das exclusões, dentro do callback da transação IndexedDB, relê sessão/base e recusa qualquer referência, mesmo com proprietário da foto inconsistente. Foto e remoção desse ID dos diários correspondentes são atômicas; diários com outros IDs permanecem. Formatos de diário não interpretáveis são preservados.
- Cancelar ou `Esc` não escreve. Logout, `storage` e `pagehide` limpam a lista, fecham a confirmação e invalidam resultados assíncronos antigos. Cada ação consulta novamente o estado, sem confiar na listagem anterior.
- Nenhum arquivo é associado por inferência. Fotos referenciadas não podem ser copiadas/descartadas por essa interface. Uma base ilegível ou parcialmente inválida impede a revisão em vez de classificar fotos como órfãs com base numa leitura parcial. Sessões continuam sendo demonstrativas, sem autorização de servidor.

O esquema IndexedDB e todas as chaves/versões internas continuam iguais. Os três rótulos visuais antigos foram atualizados para **Versão 2.1**, sem migração de dados.

### 5.5 Evidência automatizada pós-2.1

Referência: 142 testes aprovados antes das alterações. Após a correção: **169 aprovados**, sendo 19 novos casos em `tests/recuperacao-anexos.test.cjs` e 8 de interface/rótulos em `tests/cadastro.test.cjs`. Os cenários anteriores permanecem; a asserção de leituras do teste normal agora inclui a releitura de confirmação do lote. A validação abrange interrupção, protocolo candidato reutilizado, diários inconsistentes, cópia sem exclusão, confirmação individual, referência surgida durante a espera/rollback, logout, múltiplas abas, falhas de localStorage/IndexedDB, formulário preservado, repetição e legado. Uma falha de atualização da lista depois de um descarte confirmado é comunicada separadamente, sem afirmar que o descarte falhou nem ocultar a falha de leitura.

Os testes usam ambientes isolados em memória, incluindo DOM e IndexedDB simulados. Nenhum dado real de navegador foi manipulado. Sem ferramenta de navegador automatizado nesta sessão, layout, diálogo nativo, download e IndexedDB reais continuam pendentes de homologação manual. Backup anterior às alterações: `backups/antes-correcao-pos-2.1-2026-11-16.zip`; os relatórios históricos anteriores foram preservados.

Arquivos desta correção: criados `js/anexos-recuperacao.js` e `tests/recuperacao-anexos.test.cjs`; alterados `js/anexos.js`, `js/storage.js`, `js/ocorrencias.js`, `admin/dashboard.html`, `admin/login.html`, `index.html`, `nova-ocorrencia.html`, `css/anexos.css`, `tests/anexos.test.cjs`, `tests/cadastro.test.cjs`, `tests/helpers/anexos.cjs`, `README.md` e esta documentação. Nenhum outro arquivo existente foi alterado ou removido.

---

## 6. Sessões

### 6.1 Cidadão

- **Cadastro:** valida e normaliza → salt de 16 bytes → PBKDF2-SHA-256, 600.000 iterações, 256 bits (`crypto.subtle.deriveBits`) → `SGOCidadaos.repositorio.inserir`, que relê a base e verifica e-mail/ID duplicados dentro da Web Lock `sgo:cidadaos:v1`. Não inicia sessão.
- **Login:** a derivação também é executada quando o e-mail não existe (com salt zerado), a comparação percorre a string inteira e a mensagem de erro é a mesma para e-mail inexistente e senha incorreta. Depois confere se a conta ainda existe e grava `{ cidadaoId }` no sessionStorage.
- **Sessão:** `obterSessao()` lê o ID e busca a conta a cada chamada; sessão malformada ou sem conta é removida e tratada como visitante. O retorno público é `{ id, nome }`.
- **Logout:** remove somente `sgo:cidadaoSessao:v1`. Login e logout disparam `sgo:cidadao-sessao`.
- Uma versão incremental (`versaoSessao`) cancela logins pendentes se houver logout durante a derivação.
- Web Crypto indisponível (contexto inseguro) bloqueia o formulário com orientação; não há alternativa em texto puro.

### 6.2 Administração

- `admin.js` compara usuário e senha com valores fixos no código e grava `sgo:adminLogado = "true"`.
- `proteger()` é chamado ao carregar, ao recuperar foco (edição), antes de salvar e após operações assíncronas; sem sessão, oculta o conteúdo e redireciona para `login.html`.
- `exportarRecuperacao()` (em `storage.js`) também exige a flag administrativa.

---

## 7. Histórico e notificações

### 7.1 Evento de histórico

Criado por `atualizar()` dentro da ocorrência:

```json
{
  "id": "<ocorrenciaId>:<data ISO>",
  "ocorrenciaId": "<id da ocorrência>",
  "tipo": "atualizacao",
  "data": "<igual à nova dataAtualizacao>",
  "origem": "administracao",
  "alteracoes": { "respostaAtualizada": true, "statusAnterior": "Recebida", "statusNovo": "Em andamento" }
}
```

`statusAnterior`/`statusNovo` existem somente quando o status muda. O texto da resposta não é copiado. Regras validadas na leitura: IDs únicos na base inteira; datas entre a criação e a última atualização, em ordem não decrescente; cada `statusAnterior` igual ao `statusNovo` do evento de status anterior; o último `statusNovo` igual ao status atual; evento sem status precisa ter `respostaAtualizada: true`. Não há eventos retroativos para registros antigos.

`SGOAcompanhamento.exibirHistorico(secao, ocorrencia)` renderiza a mesma linha do tempo na consulta e no atendimento administrativo, sem IDs nem origem.

### 7.2 Notificações

- **Derivadas, não armazenadas:** `SGOAcompanhamento.listar()` percorre `historico` das ocorrências de `listarDoCidadao()` e mantém os eventos com data ≥ criação da conta. Ordem: mais recentes primeiro.
- **Leitura:** `marcar(ids)` (sob a Web Lock `sgo:notificacoes-lidas:v1:<id>`) revalida sessão e propriedade dos eventos, une os IDs aos já lidos e grava a chave da conta; depois dispara `sgo:notificacoes`.
- **Interface:** `notificacoes-ui.js` mantém o contador acessível (`aria-label` "Notificações: N não lidas"), reutiliza as linhas existentes e descarta respostas de contas anteriores após logout ou troca de conta.

---

## 8. Indicadores e relatórios

| Local          | Indicador                    | Cálculo                                                                                  |
| -------------- | ---------------------------- | ---------------------------------------------------------------------------------------- |
| Página inicial | Total, resolvidas            | sobre toda a base                                                                        |
| Meu Painel     | Total                        | registros da conta (inclui canceladas)                                                   |
| Meu Painel     | Aguardando atendimento       | Recebida + Em análise                                                                    |
| Meu Painel     | Em andamento, Resolvidas     | contagem do status                                                                       |
| Dashboard      | Total e cinco status         | sobre toda a base disponível                                                             |
| Dashboard      | Taxa de resolução            | Resolvida ÷ total × 100, uma casa decimal; "—" sem registros                             |
| Dashboard      | Alta prioridade              | gravidade Alta ou Urgente, qualquer status                                               |
| Dashboard      | Pendentes há 7 dias ou mais  | status diferente de Resolvida/Cancelada e `idade ≥ DIAS_PENDENCIA` (7)                   |

`idade = max(0, floor((agora − dataCriacao) / 86.400.000 ms))` — dias completos de 24 h pelo relógio local.

**Gráficos:** para status, tipos e gravidades, `grafico()` cria um `<svg>` decorativo (`aria-hidden`) com uma barra por categoria, largura proporcional ao maior valor (mínimo 1), e uma lista `<dl>` com rótulos e valores como alternativa textual. As categorias vêm de `SGO.STATUS`, `SGO.TIPOS` e `SGO.GRAVIDADES`.

**Seleção da tabela (`selecionar`):** filtros exatos de status/tipo/gravidade; busca normalizada (NFD sem acentos, minúsculas) no protocolo ou na descrição; período pela `dataCriacao` em dia local, com a data final inclusiva (limite exclusivo no início do dia seguinte). Ordenações: `recentes`, `antigas`, `gravidade-desc`, `gravidade-asc`, `status` (ordem de `SGO.STATUS`) e `protocolo` (comparação numérica). Desempate: data mais recente e depois protocolo/ID (em `antigas`, somente protocolo/ID).

**Paginação (`paginar`):** tamanhos 10, 25 ou 50 (outro valor vira 10); a página é limitada ao intervalo válido; sem resultados, página 0 de 0.

**CSV (`exportarCsv`):** BOM UTF-8, `;`, CRLF, todos os campos entre aspas com aspas internas duplicadas, números com vírgula decimal, datas `toLocaleString('pt-BR', { hour12: false })`. `celulaCsv` prefixa `'` em textos que comecem (após espaços) por `=`, `+`, `-` ou `@`, ou por tabulação/quebra de linha. O nome do arquivo usa `new Date().toISOString()`, ou seja, a data **UTC**.

**Assinatura de atualização:** o dashboard só recalcula quando muda o JSON dos registros ou a idade das pendências antigas, preservando os nós da tabela e dos gráficos em retornos de foco sem mudanças.

---

## 9. Integridade e concorrência

### 9.1 Leitura e escrita

- `lerBase(permitirParcial)` interpreta e valida a base inteira. Em caso de erro estrutural num formato reconhecido, as **leituras** (`listar`, `inicializar`, buscas) recebem somente os registros válidos e sem identidade repetida — registros em conflito de ID ou protocolo são todos omitidos.
- **Escritas** (`criar`, `atualizar`) exigem a base integralmente válida; caso contrário, ficam bloqueadas.
- Nada é reparado, migrado ou regravado automaticamente.
- `SGO.obterIntegridade()` retorna `{ mensagem, parcial, exportavel }`; mudanças disparam `sgo:integridade`, e `app.js` mostra o aviso e, para a sessão administrativa, o botão de exportação JSON (`{ chave, conteudoBruto }`).

### 9.2 Web Locks

| Nome do lock                         | Protege                                     | Sem a API                                         |
| ------------------------------------ | ------------------------------------------- | ------------------------------------------------- |
| `sgo:ocorrencias:v1`                 | leituras e escritas do repositório e fotos  | executa sem exclusão; **fotos são recusadas**     |
| `sgo:cidadaos:v1`                    | inserção de contas                          | executa sem exclusão (use uma aba)                |
| `sgo:notificacoes-lidas:v1:<id>`     | marcação de leitura                         | executa sem exclusão                              |

A edição administrativa usa também controle otimista: o registro lido na tela é comparado com o atual dentro da mesma exclusão da escrita.

---

## 10. Atualização entre abas e ciclo de vida

Não há polling. As telas reagem a eventos do navegador e a eventos próprios:

| Módulo                    | `storage`                               | `focus`        | `pageshow`             | `pagehide`         | Eventos próprios                         |
| ------------------------- | --------------------------------------- | -------------- | ---------------------- | ------------------ | ---------------------------------------- |
| `app.js`                  | ocorrências                             | —              | indicadores (bfcache)  | —                  | `sgo:integridade`                        |
| `consulta.js`             | ocorrências                             | —              | refaz a busca (bfcache)| —                  | —                                        |
| `mapa-geral.js`           | ocorrências                             | —              | recarrega (bfcache)    | —                  | —                                        |
| `admin.js` (edição)       | ocorrências                             | `proteger()`   | recarrega (bfcache)    | —                  | —                                        |
| `dashboard.js`            | ocorrências                             | recarrega      | recarrega (bfcache)    | invalida leituras  | —                                        |
| `minhas-ocorrencias.js`   | ocorrências, contas, sessão             | recarrega      | recarrega (bfcache)    | limpa os dados     | `sgo:cidadao-sessao`                     |
| `notificacoes-ui.js`      | ocorrências, contas, sessão, leituras   | atualiza       | atualiza               | limpa              | `sgo:cidadao-sessao`, `sgo:notificacoes` |
| `cidadao-ui.js`           | contas, sessão                          | —              | atualiza o cabeçalho   | —                  | `sgo:cidadao-sessao`                     |
| `anexos-ui.js`            | —                                       | —              | redesenha prévias (bfcache) | revoga URLs   | —                                        |

"(bfcache)" indica que a ação ocorre quando a página volta do cache de navegação (`evento.persisted`). Um evento `storage` com `key === null` (limpeza total) também dispara as atualizações. Leituras assíncronas usam contadores de versão para descartar respostas obsoletas.

---

## 11. Mapas

- `criarBase()` cria o mapa Leaflet com zoom pela roda do mouse desativado, controles de zoom em português e camada `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (zoom máximo 19, atribuição ao OpenStreetMap). Visualização inicial: `[-28.6773, -49.369]`, zoom 14 (Criciúma/SC).
- Mensagens de estado acompanham os eventos `loading`, `tileload`, `tileerror` e `load` da camada.
- **Seletor (cadastro):** um único marcador; o clique só é aceito quando as imagens carregaram sem erro; coordenadas normalizadas com `wrap()`; `Enter` no contêiner seleciona o centro.
- **Visão geral (mapa e atendimento):** marcadores `divIcon` com classe por status, popup montado com `textContent` (somente protocolo, tipo, gravidade, status), enquadramento com `fitBounds` (margem 35 px, zoom máximo 16) e `focar(id)` com zoom 16.
- Sem `window.L`, `criarBase` lança erro: o cadastro desabilita o envio, o mapa geral mostra "Mapa indisponível" e o atendimento continua sem mapa.

---

## 12. Convenções de código

- Identificadores, mensagens e comentários em português.
- Formatação Prettier (`.prettierrc.json`): 100 colunas, 2 espaços, aspas simples no JS e duplas no CSS, ponto e vírgula, sem vírgula final, CRLF.
- Conteúdo vindo dos dados é inserido com `textContent`/`createElement`. `innerHTML` aparece apenas em `app.js` (cabeçalho e rodapé), com textos fixos do código e os atributos `data-*` da própria página.
- Mensagens de erro de armazenamento informam que os dados foram preservados.
- Estilos de status: badges aceitam a classe `status-*` (administração, mapa) ou o atributo `data-status` (consulta, painel, histórico); `css/style.css` cobre as duas formas na mesma regra.

---

## 13. Limitações arquiteturais

- **Sem servidor:** autenticação, autorização, protocolo e horário dependem do navegador do usuário e podem ser manipulados.
- **Dados por origem:** não há sincronização, compartilhamento entre dispositivos ou backup automático.
- **Sem transação conjunta** entre localStorage e IndexedDB; interrupções ainda podem deixar arquivos pendentes. Eles são preservados, têm recuperação individual e não bloqueiam novos lotes independentes. Falhas reais de quota/permissões ou da base ainda podem impedir fotos (seções 5.3–5.5).
- **Escrita da base inteira:** cada gravação serializa todas as ocorrências em uma única chave; o limite prático é a cota de localStorage do navegador.
- **Leituras completas:** listagens leem e validam toda a base a cada chamada; adequado ao volume de uma demonstração, sem medição de desempenho em navegador.
- **Concorrência** garantida apenas com Web Locks.
- **Testes** com DOM, Leaflet e IndexedDB simulados; o comportamento em navegador real não está coberto por automação.

Redundâncias de código identificadas e recomendações de refatoração estão em [REVISAO-FINAL-2.1.md](REVISAO-FINAL-2.1.md).
