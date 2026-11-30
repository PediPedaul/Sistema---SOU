# Histórico das etapas 1.0 a 2.0 — SOU

> **Registro histórico.** Este arquivo preserva, sem alterações, o conteúdo do `README.md` ao final da Etapa 2.0 (16/11/2026). Na Etapa 2.1 o README foi reorganizado para descrever o estado atual do sistema, e o registro de cada etapa foi mantido aqui.
>
> Os textos abaixo descrevem o projeto **no momento de cada etapa**: contagens de testes, pendências e sugestões podem ter sido superadas. Para o estado atual, consulte o [README.md](README.md), a [DOCUMENTACAO-TECNICA.md](DOCUMENTACAO-TECNICA.md) e a [REVISAO-FINAL-2.1.md](REVISAO-FINAL-2.1.md). Uma cópia idêntica do README anterior também está em `backups/antes-etapa-2.1-2026-11-16.zip`.

---

# Sistema de Gestão de Ocorrências Urbanas

**Etapa 2.0 — auditoria geral e estabilização das funcionalidades 1.0 a 1.8.**

O escopo funcional das Etapas 1 a 5 foi preservado, com a identidade visual das Etapas 1.1 a 1.3, as contas locais da Etapa 1.4, o painel pessoal da Etapa 1.5 e as correções da revisão intermediária. A Etapa 1.6 acrescenta fotografias opcionais. A Etapa 1.7 acrescenta histórico e notificações locais. A Etapa 1.8 amplia a análise administrativa. A auditoria 2.0 confirmou 128 testes iniciais e concluiu com 142 aprovações, sem falhas. **A aprovação visual para apresentação ainda está pendente:** os serviços de navegador e computer-use estavam indisponíveis, portanto não foi possível verificar renderização, console real e os quatro tamanhos de tela no navegador.

## Objetivo

Permitir que cidadãos registrem problemas urbanos, recebam um protocolo e acompanhem o atendimento. A administração demonstrativa consulta os registros, altera o status e responde ao cidadão. Nenhuma solicitação é enviada a um órgão público.

## Tecnologias

- HTML5, CSS3 próprio e JavaScript puro.
- Leaflet 1.9.4 e OpenStreetMap.
- localStorage para ocorrências e contas; sessionStorage para as sessões cidadã e administrativa, independentes.
- IndexedDB nativo para os Blobs das fotografias; Web Locks para coordenar seu salvamento entre abas.
- Web Crypto API para PBKDF2, sem dependências externas.
- Node.js é opcional e usado **somente para executar os testes**.

A aplicação não usa PHP, XAMPP, MySQL, Bootstrap, frameworks JavaScript ou backend. Não exige npm, compilação ou instalação de dependências da aplicação.

## Funcionalidades — US01 a US09

| História | Implementação na V1.0 | Situação |
| --- | --- | --- |
| US01 | Seleção do ponto no mapa, marcador único reposicionável e coordenadas obrigatórias | Implementada |
| US02 | Classificação por tipo e gravidade | Implementada |
| US03 | Descrição obrigatória, rejeitando texto vazio ou somente espaços | Implementada |
| US04 | Protocolo automático sequencial por ano, destacado na confirmação | Implementada |
| US05 | Consulta por protocolo, ignorando maiúsculas/minúsculas e espaços | Implementada |
| US06 | Exibição da resposta do órgão ou mensagem de ausência de retorno | Implementada |
| US07 | Mapa geral, enquadramento, legenda por status e popups com campos públicos | Implementada |
| US08 | Atualização administrativa de status e resposta com data automática | Implementada |
| US09 | Dashboard, seis indicadores, tabela e filtros combinados | Implementada |

Também estão disponíveis navegação responsiva, mensagens visuais, cópia de protocolo, controles por teclado no mapa de cadastro e uma lista para acessar registros sobrepostos no mapa geral. O botão de cópia apresenta instrução manual se o navegador bloquear a área de transferência.

## Como executar no VS Code

1. Abra esta pasta pelo menu **Arquivo → Abrir Pasta**.
2. Se necessário, abra **Extensões** (`Ctrl+Shift+X`), procure **Live Server**, de **Ritwick Dey**, e instale.
3. No explorador do VS Code, clique com o botão direito em `index.html`.
4. Escolha **Open with Live Server**.
5. Use a URL aberta pelo VS Code e navegue pelos links do sistema. Mantenha o mesmo endereço e porta em todas as páginas.
6. Mantenha acesso à internet para carregar a biblioteca Leaflet e as imagens de mapa do OpenStreetMap.

O Live Server apenas serve arquivos estáticos; não existe backend de aplicação.

Também é possível abrir `index.html` diretamente. Entretanto, em URLs `file://`, localStorage/sessionStorage podem ser bloqueados ou separados por arquivo, dependendo do navegador. **Para o fluxo integrado de cadastro, consulta e administração, use Live Server.** `file://`, `localhost`, `127.0.0.1` e portas diferentes não compartilham necessariamente os dados.

## Conta do cidadão — Etapa 1.4

O botão **Entrar** do cabeçalho público abre `login.html`. O link **Criar conta** abre `cadastro.html`. O acesso da equipe continua separado em **Administração** → `admin/login.html`.

1. Crie uma conta com nome, e-mail, senha de pelo menos oito caracteres e confirmação idêntica.
2. Após a confirmação, abra o login; o cadastro não inicia uma sessão automaticamente.
3. Entre e confira **Olá, Nome**, **Meu Painel** e **Sair** no cabeçalho. Atualize a página para conferir a restauração da identificação.
4. Saia, crie uma segunda conta com outro e-mail e faça login para verificar a troca de identificação.
5. Confira também campos vazios, e-mail inválido/duplicado, senha curta, confirmação diferente e credenciais incorretas.

Nomes têm espaços externos removidos e espaços consecutivos normalizados; e-mails são comparados em minúsculas, sem espaços externos. Espaços internos tornam o e-mail inválido. Senhas são comparadas exatamente, sem remover espaços. Os limites são 120 caracteres no nome, 254 no e-mail e 1024 na senha.

**Autenticação apenas demonstrativa:** os dados e a sessão podem ser inspecionados ou modificados pelo navegador. Use dados fictícios e não reutilize senhas pessoais. Não existe confirmação de e-mail, recuperação de senha, servidor ou proteção adequada para produção.

### Contas e credenciais

O repositório `SGOCidadaos.repositorio`, em `js/cidadaos-storage.js`, utiliza somente a chave **`sgo:cidadaos:v1`** do localStorage:

```text
{ versao: 1, cidadaos: [
  { id, nome, email, credencialDerivada, salt,
    algoritmo: "PBKDF2", hash: "SHA-256", iteracoes: 600000, dataCriacao }
] }
```

O ID tem 16 bytes aleatórios representados em hexadecimal; a data usa ISO 8601. Cada conta recebe um salt individual de 16 bytes, gerado por `crypto.getRandomValues`. A credencial tem 256 bits, derivados com `crypto.subtle` e armazenados em hexadecimal. A senha e sua confirmação não são persistidas. Os parâmetros seguem a referência de [armazenamento de senhas da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

Web Crypto exige um contexto compatível: use HTTPS ou Live Server em `localhost`/`127.0.0.1`. Acesso por IP de rede em HTTP pode não oferecer `crypto.subtle`. Quando a API não está disponível, o formulário apresenta orientação e bloqueia o envio, sem alternativa em texto puro. Consulte a [documentação de deriveBits no MDN](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveBits).

A base de contas só é criada ao salvar uma conta válida. Dados corrompidos, versões incompatíveis, parâmetros inválidos, bloqueio de armazenamento e falta de espaço geram erros sem apagar a base. Web Locks serializa a verificação de duplicidade e a escrita entre abas; sem essa API, use uma única aba para cadastrar contas.

### Sessões independentes

`js/cidadao-auth.js` expõe `SGOCidadaoAuth.cadastrar(dados)`, `entrar(dados)`, `obterSessao()` e `sair()`. Cadastro e login são assíncronos; sessão e logout são síncronos. O retorno público contém apenas `{ id, nome }`. A interface e os formulários ficam em `js/cidadao-ui.js`.

A sessão cidadã usa **`sgo:cidadaoSessao:v1`**, contendo somente `{ "cidadaoId": "identificador" }`. A identificação é lida da conta correspondente a cada recarga ou retorno pelo histórico. Sessões malformadas ou sem conta correspondente voltam ao estado de visitante. O logout remove exclusivamente essa chave; não apaga contas, ocorrências nem `sgo:adminLogado`.

sessionStorage pertence à sessão da aba. Duplicar uma aba ou abri-la por uma janela com `opener` pode copiar o estado inicial, conforme o navegador; depois, as sessões são independentes. Reabrir sessões restauradas também depende do navegador. O botão **Sair** é a forma explícita de encerrar a sessão.

Login e logout emitem o evento local `sgo:cidadao-sessao`, usado para atualizar o cabeçalho e limpar/recarregar o painel. A sessão administrativa continua independente.

### Ponto de recuperação

Antes das alterações, foi criado `backups/antes-etapa-1.4-2026-11-11-35b10f07.zip`, com o código, recursos e testes anteriores. Para recuperar, extraia em outra pasta e compare antes de substituir arquivos. O ZIP não contém os dados de localStorage/sessionStorage do navegador.

A Etapa 1.5 possui seu próprio ponto anterior às modificações: `backups/antes-etapa-1.5-2026-11-11-fe49ca95.zip`.

A revisão intermediária possui o backup `backups/antes-correcao-pos-revisao-2026-11-13.zip`, criado antes das correções e contendo também as configurações do Prettier. Ele preserva a versão já formatada pelo Claude, sem dados do navegador.

Antes da Etapa 1.6, foi criado `backups/antes-etapa-1.6-2026-11-13.zip`. Os ZIPs de código e a exportação JSON do localStorage **não incluem os Blobs do IndexedDB**.

## Meu Painel — Etapa 1.5

`minhas-ocorrencias.html` reúne somente as ocorrências cujo `usuarioId` corresponde ao ID estável da conta autenticada. O cadastro público permanece disponível para visitantes. O proprietário é obtido da sessão no momento da gravação, inclusive quando há espera por Web Locks; um valor enviado pelo formulário não pode definir outra conta. Se a leitura da sessão falhar, o cadastro apresenta erro sem gravar uma associação incerta.

Novas ocorrências autenticadas recebem `usuarioId` com o ID da conta; novas ocorrências de visitantes recebem `usuarioId: null`. Registros anteriores sem esse campo permanecem intactos, acessíveis pela consulta pública, pelo mapa e pela administração. Não há migração, reivindicação nem associação por nome/e-mail.

O painel apresenta saudação, lista por data de criação decrescente e quatro indicadores: total (inclui canceladas), aguardando atendimento (Recebida + Em análise), em andamento e resolvidas. Os indicadores consideram todos os registros da conta, independentemente dos filtros. A pesquisa por parte do protocolo ignora espaços e maiúsculas/minúsculas; filtros de status e tipo funcionam em conjunto. **Limpar filtros** restaura a lista completa. Conta sem registros e pesquisa sem resultados têm mensagens distintas.

**Ver detalhes** abre a consulta existente em `consultar.html?protocolo=OC-2026-0009`, que carrega os dados e a resposta administrativa automaticamente. O painel lê a mesma base das demais telas, sem armazenamento duplicado, ao abrir, recuperar o foco, retornar pelo histórico ou receber mudanças de armazenamento/sessão. Respostas de leituras pendentes de outra sessão são descartadas, e o conteúdo é limpo ao sair da página ou encerrar a sessão.

Sem sessão cidadã, o painel redireciona a `login.html?retorno=painel`. Após autenticação, retorna ao painel. Esse parâmetro aceita somente o destino predefinido `painel`, sem redirecionamento para URLs arbitrárias. Estar autenticado como administrador não libera o painel cidadão.

### Como testar a área pessoal

1. Entre com a conta A, registre uma ocorrência e anote o protocolo. Abra **Meu Painel** e confira os dados e o indicador de aguardando atendimento.
2. Use **Ver detalhes** e confira descrição, localização, datas e mensagem de ausência de resposta. Recarregue a página e retorne ao painel.
3. Saia e entre com a conta B. O registro da conta A não deve aparecer. Retorne à conta A e confira novamente.
4. Saia e registre como visitante. Consulte o protocolo publicamente; esse registro não deve aparecer no painel de nenhuma conta.
5. Na administração, altere o status e a resposta do registro da conta A. Retorne ao painel A: confira o status, os indicadores e a resposta em **Ver detalhes**.
6. Teste protocolo, status e tipo individualmente e em conjunto, limpe os filtros e pesquise algo inexistente. Uma conta nova deve apresentar o convite para registrar a primeira ocorrência.
7. Recarregue as páginas e confira também os registros antigos na consulta, no mapa e no dashboard administrativo.

O isolamento é **demonstrativo**, feito no navegador. Os registros continuam na consulta pública e podem ser inspecionados/modificados no armazenamento local; não existe privacidade ou autorização de produção.

## Login administrativo

Abra **Área administrativa** no menu ou `admin/login.html`.

- **Usuário:** `admin`
- **Senha:** `admin123`

É apenas autenticação demonstrativa. A flag `sgo:adminLogado = true` fica em sessionStorage; a senha não é persistida. A sessão é da aba, permanece durante recargas e é removida pelo botão **Sair**. Outra aba pode ter uma sessão independente.

Dashboard e edição verificam a sessão e redirecionam ao login quando necessário, inclusive ao retornar pelo histórico. Essa verificação no cliente **não protege os dados para produção**.

## Fluxo para apresentação

Use dados fictícios e o mesmo endereço do Live Server.

1. Na página inicial, clique em **Registrar ocorrência**.
2. Clique em um ponto do mapa. Clique em outro para conferir que apenas um marcador permanece e as coordenadas mudam.
3. Selecione **Buraco na via**, gravidade **Alta**, e descreva:  
   `Buraco de grande porte próximo ao cruzamento.`
4. Registre e use **Copiar protocolo**. Se a cópia automática falhar, selecione o protocolo e copie manualmente.
5. Em **Consultar**, pesquise esse protocolo. Confira tipo, gravidade, descrição, status, coordenadas e datas.
6. Em **Mapa**, confirme o registro e abra seu popup. Somente protocolo, tipo, gravidade e status aparecem.
7. Entre na administração com as credenciais de demonstração.
8. Busque o protocolo. Combine também filtros de status, tipo e gravidade; eles funcionam em conjunto. A busca aceita protocolo ou parte da descrição.
9. Clique em **Visualizar / Editar** e altere o status para **Em andamento**.
10. Escreva:  
    `A equipe responsável foi acionada para vistoria no local.`
11. Salve, confira a confirmação e volte ao painel. Os indicadores são recalculados a partir de toda a base, independentemente dos filtros.
12. Clique em **Sair** e consulte o protocolo na área pública. Confirme o novo status, a resposta e a data de atualização.
13. Recarregue as páginas e repita a busca. A ocorrência deve continuar disponível, inclusive no mapa.

Em uma base nova com os oito exemplos de 2026, o primeiro cadastro gera `OC-2026-0009`. Uma base já utilizada pode gerar outro número. O ano segue o relógio local do navegador.

## Armazenamento e compatibilidade

A persistência dos dados estruturados das ocorrências está centralizada em `js/storage.js`. As telas usam `SGO.repositorio`; nenhuma ocorrência é duplicada em outro armazenamento. As fotografias usam o módulo separado `js/anexos.js` e ficam no IndexedDB.

A chave permanece **`sgo:ocorrencias:v1`**, com a estrutura:

```json
{
  "versao": 1,
  "sequencias": { "2026": 8 },
  "ocorrencias": []
}
```

O exemplo acima ilustra uma base vazia que já emitiu oito protocolos; não é o conteúdo inicial de demonstração.

Cada registro contém: `id`, `protocolo`, `tipo`, `gravidade`, `descricao`, `latitude`, `longitude`, `status`, `resposta`, `dataCriacao` e `dataAtualizacao`. IDs são strings e datas são ISO 8601. A Etapa 1.5 acrescenta `usuarioId`, opcional para compatibilidade: ID da conta (32 caracteres hexadecimais minúsculos) ou `null`. A chave e a versão da base permanecem iguais.

A Etapa 1.6 acrescenta somente `anexosIds`, um array opcional de até três IDs únicos de fotografias (32 caracteres hexadecimais). Registros antigos e novos registros sem fotos continuam sem esse campo; nenhum conteúdo binário ou Base64 é gravado no localStorage.

- Os oito exemplos fictícios, na região de Criciúma/SC, são criados somente se a chave não existir.
- Recarregar a página ou manter uma lista vazia não recria os exemplos.
- Bases anteriores sem `sequencias` continuam compatíveis. O metadado é derivado dos protocolos existentes e salvo na próxima escrita, preservando os registros.
- A próxima sequência considera o maior número já persistido e os protocolos presentes, mesmo fora de ordem. Não regride enquanto o contador for preservado.
- O formato é `OC-AAAA-NNNN`, com pelo menos quatro dígitos na sequência. Depois de 9999, continua em 10000.
- Edições não criam outro registro, não alteram `dataCriacao` e avançam `dataAtualizacao`, inclusive em salvamentos no mesmo milissegundo.
- A comparação da versão editada e a escrita são executadas na mesma operação do repositório. Com Web Locks, operações entre abas são serializadas, evitando que duas edições da mesma versão sobrescrevam silenciosamente uma à outra.
- JSON inválido, coordenadas inválidas, dados duplicados, bloqueio de armazenamento e falta de espaço geram mensagens visuais. A base não é apagada nem sobrescrita automaticamente.
- Limpar o armazenamento remove os dados e contadores; uma nova inicialização recria a demonstração. Não faça isso na base que deseja preservar.

### Contrato do repositório

Todos os métodos retornam Promises:

```js
await SGO.repositorio.inicializar();
await SGO.repositorio.listar();
await SGO.repositorio.listarDoCidadao();            // somente a sessão cidadã atual
await SGO.repositorio.buscarPorProtocolo(protocolo); // objeto ou null
await SGO.repositorio.buscarPorId(id);              // objeto ou null
await SGO.repositorio.criar({ tipo, gravidade, descricao, latitude, longitude });
await SGO.repositorio.criar({ tipo, gravidade, descricao, latitude, longitude }, arquivos);
await SGO.repositorio.recuperarAnexos();            // quando o módulo de anexos estiver carregado
await SGO.repositorio.atualizar(id, { status, resposta }, registroLidoAnteriormente);
```

O terceiro argumento de `atualizar` é opcional para compatibilidade; a tela administrativa sempre o fornece para detectar edições desatualizadas. Somente status e resposta podem ser editados, preservando também `usuarioId`. O cadastro gera identidade, protocolo, status inicial **Recebida**, resposta vazia, datas e proprietário pela sessão. `listarDoCidadao()` exige sessão cidadã válida antes e após a leitura e não recebe um ID de usuário externo.

### Revisão intermediária — estabilidade e recuperação

Foram confirmados dois problemas: o painel ocultava e recriava seu conteúdo a cada retorno de foco; um único registro inválido impedia consultar todos os demais.

- **Painel:** durante atualizações da mesma sessão, mantém o conteúdo e os filtros visíveis. Cartões sem mudanças conservam os mesmos elementos DOM; apenas cartões alterados, incluídos ou removidos precisam ser atualizados. Logout, troca de conta e falhas de leitura continuam limpando conteúdo que não deve ser apresentado.
- **Leitura parcial:** em uma base reconhecida, registros válidos e com identidades únicas continuam disponíveis. Um aviso informa que a listagem e os indicadores são parciais. Todos os registros envolvidos em um conflito de ID ou protocolo são omitidos da exibição, sem escolher uma duplicata arbitrariamente. Nenhum item é removido do localStorage.
- **Gravações:** cadastro e edição continuam exigindo a base integralmente válida. Enquanto houver inconsistência, são bloqueados para evitar apagar itens omitidos ou gerar protocolos sobre uma sequência incerta. Não há reparação, reinicialização nem migração automática.
- **Falha integral:** JSON ilegível, estrutura/versão desconhecida ou ausência de registros utilizáveis mantêm uma mensagem de erro, em vez de parecer uma base vazia. Se o navegador bloquear o acesso ao armazenamento, não há como exportar seu conteúdo.

**Como exportar para recuperação:** quando houver inconsistência e o texto bruto ainda estiver acessível, entre na administração existente. O aviso apresenta **Exportar cópia de recuperação (JSON)**. O arquivo `sou-recuperacao-ocorrencias.json` contém somente `{ chave, conteudoBruto }`: `conteudoBruto` preserva exatamente a string da chave `sgo:ocorrencias:v1`, inclusive espaços e JSON malformado. A base de contas e as sessões não são exportadas. Nas páginas públicas aparece apenas a orientação para acessar a administração; o conteúdo bruto não é renderizado. A sessão administrativa é conferida novamente no clique. Essa restrição continua demonstrativa, como o restante da aplicação local.

O método `SGO.repositorio.exportarRecuperacao()` retorna o JSON da cópia sem passar pela validação principal. `SGO.obterIntegridade()` informa apenas mensagem, indicação de leitura parcial e disponibilidade dos dados brutos. O evento `sgo:integridade` atualiza o aviso compartilhado. A estrutura persistida e suas chaves não mudaram.

**Mapas:** foram inspecionados os eventos `loading`, `tileload`, `tileerror` e `load` e o [código do GridLayer do Leaflet 1.9.4](https://github.com/Leaflet/Leaflet/blob/v1.9.4/src/layer/tile/GridLayer.js). Os cenários simulados de cadastro, mapa geral e detalhes administrativos encerraram a mensagem de carregamento após `load`, preservaram os avisos de falha e recuperaram o estado após um novo ciclo bem-sucedido. O aviso persistente não foi reproduzido nesses testes; `js/mapa.js` e os demais scripts de mapas foram mantidos intactos. A indisponibilidade do serviço de computer-use impediu confirmar o comportamento em um navegador normal.

Para conferir manualmente, entre no painel, aplique filtros e alterne entre abas; depois altere um status na administração e retorne ao painel. Verifique também os três mapas após carregamento, zoom, recarga e falha de conexão, além do console. Testes de corrupção devem usar uma origem/perfil descartável: nunca altere a base real para simular erros. A suíte automatizada já cobre essas inconsistências em memória.

## Fotografias — Etapa 1.6

No cadastro, a seção **03 / Fotografias do problema** permite adicionar até três arquivos JPG/JPEG, PNG ou WebP. Os limites exibidos de 5 MB por imagem e 15 MB no conjunto correspondem a `5 × 1024²` e `15 × 1024²` bytes. É possível selecionar arquivos em mais de uma operação, visualizar as prévias e remover cada foto antes de enviar. O seletor nativo funciona também em celulares, sem exigir acesso à câmera.

A validação confere MIME declarado, assinatura dos bytes e decodificação por `Image.decode()`, além de limites, arquivo vazio e repetição por nome/tamanho/tipo/data de modificação. SVG, GIF, documentos e executáveis são rejeitados. Tentativas inválidas preservam as fotografias válidas já selecionadas. A seleção fica apenas em memória até a confirmação do cadastro. As URLs temporárias são revogadas ao remover fotos, concluir, trocar de ocorrência ou sair da página.

### Banco e associação

O banco **`sgo:anexos:v1`**, versão **1**, contém:

| Object store | Chave e conteúdo |
| --- | --- |
| `fotografias` | `id`; campos `ocorrenciaId`, `nomeArquivo`, `tipoMime`, `tamanho`, `dataCriacao`, `blob`; índice `ocorrenciaId` |
| `pendencias` | `id` do lote; `ocorrenciaId` e `anexosIds`, usados exclusivamente na recuperação de gravações interrompidas |

As fotos usam o ID estável da ocorrência, nunca a posição no array. A consulta recupera somente os IDs referenciados pelo registro e verifica o vínculo. Alterações administrativas de status e resposta preservam essas referências. O fluxo de proprietário continua igual: conta autenticada recebe `usuarioId`; visitante recebe `null`.

`SGOAnexos` centraliza validação, preparação dos Blobs, confirmação/limpeza de lotes e leitura por ocorrência. As páginas usam `SGOAnexosUI` para seleção e galeria. O banco é aberto sob demanda e os métodos de persistência aguardam a conclusão da transação, não somente o sucesso de cada requisição. Referências técnicas: [transações IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction) e [decodificação de imagens](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/decode).

### Ordem de gravação e falhas

1. O repositório obtém a mesma Web Lock das demais escritas, valida a base e prepara o protocolo sem persistir a nova ocorrência.
2. Todos os Blobs e o registro de pendência são salvos em uma única transação IndexedDB, solicitando durabilidade estrita.
3. Após o commit, o repositório verifica se a base e a sessão continuam iguais e grava a ocorrência com `anexosIds` no localStorage.
4. O registro de pendência é removido. Se apenas essa limpeza falhar, o cadastro continua concluído: a ocorrência e todas as fotos já estão salvas, evitando uma nova tentativa duplicada.

Se o IndexedDB falhar, nenhum lote parcial é considerado salvo. Se o localStorage falhar, somente o lote ainda não confirmado é descartado. Caso essa limpeza também falhe ou a aba seja interrompida, a pendência permanece para reconciliação ao abrir o cadastro ou tentar outro envio com fotos. Na política conservadora da Etapa 2.0, a reconciliação valida todos os lotes antes de escrever e apenas confirma diários com fotos existentes, vinculadas e referenciadas. Não remove Blobs órfãos ou inconsistentes; preparações sem referência permanecem para revisão, com erro explícito e opção de cadastrar sem fotos. Uma base inconsistente bloqueia a reconciliação para não decidir exclusões com dados incompletos.

Após falha de envio, o formulário mantém campos e seleção e oferece **Tentar novamente**, **Cancelar envio** (voltar à revisão) ou **Registrar sem fotografias**. Não há continuação silenciosa sem anexos. Envios simultâneos pelo formulário são bloqueados.

**Requisito de compatibilidade:** salvar fotos exige IndexedDB e Web Locks em um navegador atualizado, preferencialmente via Live Server em `localhost`/`127.0.0.1` ou HTTPS. Sem Web Locks, o cadastro sem fotos permanece disponível, mas a aplicação não inicia uma gravação de fotos que não possa coordenar com outras abas. Não há transação atômica conjunta entre localStorage e IndexedDB: uma interrupção pode deixar um lote temporário. Se o vínculo não puder ser comprovado, ele fica preservado para revisão manual; não há exclusão automática. Falhas persistentes de armazenamento precisam ser resolvidas no navegador; a aplicação não apaga registros antigos para liberar espaço.

### Visualização e roteiro manual

A consulta apresenta **Fotografias da ocorrência**; a administração apresenta **Registro fotográfico**. As miniaturas abrem um `<dialog>` nativo com legenda do protocolo, botão de fechar, Escape e retorno de foco. O painel pessoal reutiliza essa galeria pelo link **Ver detalhes**, sem alterar indicadores ou filtros. Registros sem fotos ocultam a seção e não dependem de IndexedDB para mostrar seus dados. Falhas nas fotos têm mensagem e nova tentativa separadas, permitindo continuar a leitura e o atendimento administrativo.

1. Registre sem fotos e consulte o protocolo para conferir o fluxo anterior.
2. Selecione três fotos, remova uma e adicione outra; confira prévias e contador antes de enviar.
3. Consulte após recarregar a página; amplie e feche por botão e Escape. Confira o retorno do foco e a navegação com Tab.
4. Repita autenticado, abrindo os detalhes pelo Meu Painel. Na administração, altere status e resposta e confirme que as fotos continuam associadas.
5. Teste arquivo acima de 5 MB, repetido, formato não permitido e arquivo com extensão de imagem mas conteúdo inválido. As fotos anteriores devem permanecer selecionadas.
6. Confira cadastro, consulta e detalhes administrativos em 1920, 1366, 768 e 390 px, incluindo o modal. Testes de indisponibilidade/quota devem usar um ambiente descartável; não danifique os dados reais.

As miniaturas exibem os arquivos originais em dimensões reduzidas, sem compressão ou edição automática. A galeria lê no máximo as três fotos da ocorrência consultada; não carrega todos os Blobs do banco. Fotos permanecem apenas no navegador/origem usados no cadastro, são públicas a quem consulta o protocolo e podem ser perdidas ao limpar o armazenamento. A exportação JSON de recuperação **não é um backup das fotos**. Nenhum arquivo é enviado a serviços externos.

## Histórico e notificações — Etapa 1.7

Antes da implementação, foi criado `backups/antes-etapa-1.7-2026-11-16.zip`, preservando a base de código da Etapa 1.6. A pasta atual do projeto é `C:\Users\User\OneDrive\Área de Trabalho\ㅤㅤㅤㅤ\Projetos_ou_Faculdade\MapsDaGurizada`.

O campo opcional `historico` fica na própria ocorrência, na mesma chave `sgo:ocorrencias:v1`. Cada evento contém `id` (ID da ocorrência + data ISO), `ocorrenciaId`, `tipo: "atualizacao"`, `data`, `origem: "administracao"` e `alteracoes`. Este último guarda `respostaAtualizada` e, apenas quando houver mudança de status, `statusAnterior` e `statusNovo`. Não contém cópias da resposta ou credenciais.

O repositório compara os valores dentro da exclusão de escrita existente e salva a ocorrência e seu evento em uma única gravação. Alterar status e resposta juntos gera um evento; salvar sem mudanças não gera evento. O comportamento anterior de avanço de `dataAtualizacao` é preservado, inclusive sem mudança; a data original de criação nunca é alterada. O horário usa o relógio local e a mesma proteção anterior para atualização monotônica, sem horário confiável de servidor. Falhas de gravação não persistem evento, status ou resposta parcialmente.

Registros antigos não recebem histórico retroativo. A consulta e os detalhes administrativos usam a mesma linha do tempo, com mensagem clara para ausência de eventos. O painel cidadão reutiliza os detalhes da consulta. A exibição pública mostra somente transições de status, indicação de resposta atualizada e datas; IDs internos e origem não são renderizados. O validador aceita ausência ou histórico vazio e rejeita evento inválido, vínculo incorreto, datas incoerentes e duplicações. O tratamento de leitura parcial e a exportação de recuperação continuam vigentes; não há reparação automática.

As notificações são derivadas dos eventos das ocorrências cujo `usuarioId` é o da sessão cidadã, filtrando eventos anteriores à criação da conta. A central não copia ocorrências nem eventos para outro armazenamento. A chave `sgo:notificacoes-lidas:v1:<id-do-cidadao>` guarda somente `{ versao: 1, eventos: [idsLidos] }`. Logout preserva a leitura. Marcar uma ou todas como lidas valida novamente a sessão e a propriedade dos eventos. Com Web Locks, as atualizações de leitura entre abas são serializadas; sem a API, permanece a limitação local de concorrência. Estado de leitura corrompido ou bloqueado gera erro e não é sobrescrito.

O sino do cabeçalho público autenticado abre a central com contador acessível, estados lida/não lida, ações individuais, marcar todas, fechar e abrir a consulta pelo protocolo. Escape fecha e devolve o foco ao sino. A central atualiza ao carregar, recuperar foco e receber eventos de armazenamento/sessão, sem polling. Linhas existentes são reutilizadas; a rolagem do painel é mantida. Logout e troca de sessão limpam a central e descartam respostas assíncronas antigas.

**Roteiro manual:** entre como cidadão, registre uma ocorrência, abra o atendimento administrativo e altere status e resposta juntos. Confira um único evento na administração e na consulta; retorne ao cidadão, confira o contador e abra a ocorrência pela notificação. Marque uma e depois todas como lidas, recarregue e confirme a persistência. Repita com outra conta e com visitante; confira que não recebem notificações da primeira. Salve sem mudar valores, teste Escape/Tab e confira fotografias, filtros e mapas. Execute em 1920, 1366, 768 e 390 px.

**Validação em 16/11/2026:** 116 testes aprovados, nenhuma falha (107 anteriores + 9 novos). Os testes também conferem a linha do tempo administrativa no fluxo com fotografias, sem perda de Blobs ou referências. Armazenamentos, DOM e eventos continuam simulados; não houve teste de navegador real, console, contraste ou responsividade visual nesta etapa porque não há ferramenta de navegador disponível na sessão. As fotos e protocolos mantêm os testes da Etapa 1.6. O isolamento entre cidadãos continua demonstrativo, sujeito à inspeção e alteração dos dados no navegador. Não há serviços externos ou garantias de segurança de produção.

Arquivos novos: `js/acompanhamento.js`, `js/notificacoes-ui.js` e `css/acompanhamento.css`. Integrações: cabeçalho, sete páginas públicas, detalhes administrativos, repositório, consulta, administração e os três arquivos de testes existentes (storage, cadastro e cidadãos). Os módulos de fotografia e o esquema IndexedDB permanecem iguais.

## Dashboard avançado — Etapa 1.8

O backup anterior às mudanças é **backups/antes-etapa-1.8-2026-11-16.zip**. Esta etapa altera a apresentação e os relatórios administrativos, sem migrar, modificar ou duplicar dados salvos.

**Análise sobre toda a base disponível:** os seis indicadores originais permanecem, acompanhados de taxa de resolução (Resolvida / total), alta prioridade (Alta + Urgente, independentemente do status), aguardando atendimento (Recebida + Em análise) e pendências antigas. Sem registros, a taxa aparece como “—” e as contagens são zero. Três gráficos de barras em SVG mostram status, tipos e gravidades. As categorias vêm das constantes existentes; rótulos e valores em listas de definição são a alternativa textual acessível. Não há biblioteca externa nem novos dados demonstrativos.

**Pendências:** a constante DIAS_PENDENCIA, em js/dashboard.js, centraliza o limite de sete dias e alimenta também os rótulos da interface. A idade usa dias completos de 24 horas desde a criação, pelo relógio local, excluindo Resolvida e Cancelada. Datas futuras têm idade zero. Não representa prazo oficial ou SLA. A tabela acrescenta “Prioridade urgente” e “Pendente há N dias”, sem alterar gravidade ou status.

**Filtros:** status, tipo, gravidade e protocolo/descrição continuam combináveis. As datas inicial e final consideram a criação no fuso local do navegador; a data final inclui seu último instante, usando o início do dia seguinte como limite exclusivo. Datas inexistentes e períodos invertidos geram mensagem, indicam os campos e bloqueiam exportação. “Limpar filtros” restaura todos os critérios, ordenação recente, tamanho 10 e primeira página.

**Ordenação e paginação:** após filtrar, a tabela ordena por mais recentes, mais antigas, maior/menor gravidade, status (ordem das constantes existentes) ou protocolo em ordem numérica. Empates usam data recente e protocolo/ID como critérios estáveis; na ordem por data antiga, o desempate usa protocolo/ID. A paginação oferece 10, 25 ou 50 registros. Mudar critérios, ordem ou tamanho volta à primeira página; atualizações ajustam a página ao intervalo válido. Sem resultados, mostra “Página 0 de 0” e navegação desabilitada. Os indicadores e gráficos não são reduzidos pelos filtros da tabela.

**Atualização:** lê o mesmo repositório ao carregar, recuperar foco, retornar pelo histórico e receber mudanças de armazenamento. Quando os dados e o dia local não mudaram, preserva os nós da tabela e dos gráficos. Não há polling. Falhas de leitura limpam resultados antigos, mostram análise indisponível e bloqueiam exportação. Se houver leitura parcial, o aviso de integridade existente informa essa condição; gráficos, tabela e CSV usam somente os registros disponíveis.

**Exportar relatório:** relê o repositório, reaplica os filtros e a ordenação atuais e exporta todas as páginas do resultado. O arquivo sou-relatorio-ocorrencias-AAAA-MM-DD.csv usa UTF-8/BOM, ponto e vírgula, CRLF, cabeçalhos em português, datas em pt-BR e coordenadas com vírgula decimal. Todos os campos recebem aspas com escape das aspas internas, preservando delimitadores e quebras de linha. Textos que possam iniciar fórmulas recebem apóstrofo, inclusive quando precedidos por espaços ou controles. Coordenadas numéricas negativas são tratadas como números. Contém apenas protocolo, tipo, gravidade, status, datas e coordenadas; exclui descrição, resposta, cidadão, sessão, histórico, fotografias e Blobs. É relatório, não backup completo.

**Arquivos:** novos js/dashboard.js, css/dashboard.css e tests/dashboard.test.cjs; alterados admin/dashboard.html, js/admin.js, tests/cadastro.test.cjs e este README. O script administrativo delega o dashboard ao módulo dedicado; login, logout e edição mantêm as rotinas anteriores. As regras de histórico, notificações e IndexedDB não foram alteradas.

**Validação em 16/11/2026:** 128 testes aprovados, nenhuma falha, incluindo os 116 anteriores, sete testes das regras e cinco fluxos de interface. Usam dados temporários em memória, inclusive 55 registros para paginação e exportação. Cobrem indicadores, SVG e texto acessível, período inclusivo, seis ordens, desempates, tamanhos de página, resultado vazio, falhas, estabilidade ao recuperar foco, atualização após atendimento, releitura na exportação e neutralização de fórmulas. Não alteram a base real.

**Roteiro manual:** compare gráficos e contagens com os registros; combine status/tipo/gravidade/protocolo e período. Inverta as datas, limpe filtros, experimente seis ordens e três tamanhos de página. Atualize uma ocorrência e retorne ao dashboard. Exporte com e sem filtros e confira todas as linhas, acentuação, datas e coordenadas no Excel em português. Use ambiente descartável para gerar muitas páginas. Confira console e layout em 1920, 1366, 768 e 390 px.

**Limitações da verificação:** não foram executados navegador real, inspeção do console, responsividade visual ou abertura do CSV em um programa de planilhas, pois não há ferramentas locais correspondentes disponíveis nesta sessão. A análise visual foi feita no código; DOM e SVG são simulados nos testes. As limitações de segurança, quota e armazenamento local das etapas anteriores permanecem.

## Auditoria e estabilização — Etapa 2.0

O relatório técnico completo está em [AUDITORIA-2.0.md](AUDITORIA-2.0.md), com escopo, oito problemas corrigidos, gravidades, causas, evidências, arquivos e pendências para a Etapa 2.1.

Backup: **backups/antes-etapa-2.0-2026-11-16.zip**. Os 44 arquivos existentes de código, páginas, estilos, testes e configuração/documentação foram revisados por inspeção e verificações estáticas/funcionais. Os dados reais do navegador não foram utilizados.

Foram corrigidos vínculos não conferidos na recuperação de fotos, falhas silenciosas da recuperação no cadastro, datas invertidas e histórico incoerente, atualização de pendências no mesmo dia, ordenação de datas com fusos distintos e dois erros de feedback nas notificações. Nenhuma nova tela, filtro, gráfico, campo, serviço ou funcionalidade foi acrescentado. Chaves e esquemas dos armazenamentos permanecem iguais.

**Resultado:** 142 testes aprovados, zero falhas (128 anteriores + 14 novos). Dois cenários antigos de recuperação foram ajustados à exigência de preservar preparações sem referência: agora verificam retenção de Blobs/diário e erro explícito. O rollback da tentativa atual que comprovadamente falhou continua restrito ao próprio lote. Os detalhes e a justificativa estão no relatório.

**Pendência operacional:** fotos sem vínculo comprovado podem bloquear um novo envio com fotos até revisão manual. Os arquivos não são apagados. Cadastro sem fotos, consulta e atendimento dos registros válidos continuam disponíveis. JSON de recuperação e ZIP de código não incluem Blobs.

Navegador, console real, IndexedDB real, seletor móvel, foco/teclado nativos, dez páginas em 1920/1366/768/390 px e abertura do CSV no Excel permanecem pendentes de teste manual. O CSV foi validado programaticamente por leitura de volta; o contraste foi calculado apenas para os pares fixos de texto/badges definidos nos estilos. Não há benchmark de desempenho no navegador. O projeto pode seguir para a organização da Etapa 2.1, sem declarar homologação completa.

## Estrutura final

```text
index.html
nova-ocorrencia.html
consultar.html
mapa.html
cadastro.html
login.html
minhas-ocorrencias.html
admin/
  login.html
  dashboard.html
  ocorrencia.html
assets/
  marca.svg
  cidade.svg
  mapa-landing.svg
  01_reportar_problemas.png
  02_acompanhar_andamento.png
  03_mapa_ocorrencias.png
css/
  style.css
  landing.css
  publicas.css
  admin.css
  conta.css
  painel.css
  anexos.css
  acompanhamento.css
  dashboard.css
js/
  app.js
  storage.js
  ocorrencias.js
  consulta.js
  mapa.js
  mapa-geral.js
  admin.js
  cidadaos-storage.js
  cidadao-auth.js
  cidadao-ui.js
  minhas-ocorrencias.js
  anexos.js
  anexos-ui.js
  acompanhamento.js
  notificacoes-ui.js
  dashboard.js
tests/
  storage.test.cjs
  cadastro.test.cjs
  cidadaos.test.cjs
  anexos.test.cjs
  dashboard.test.cjs
  auditoria.test.cjs
  helpers/
    anexos.cjs
backups/
  antes-etapa-1.4-2026-11-11-35b10f07.zip
  antes-etapa-1.5-2026-11-11-fe49ca95.zip
  antes-correcao-pos-revisao-2026-11-13.zip
  antes-etapa-1.6-2026-11-13.zip
  antes-etapa-1.7-2026-11-16.zip
  antes-etapa-1.8-2026-11-16.zip
  antes-etapa-2.0-2026-11-16.zip
README.md
```

## Revisão e testes — Etapa 2.0

Execute, se tiver Node instalado:

```sh
node --test --test-reporter=spec tests/storage.test.cjs tests/cadastro.test.cjs tests/cidadaos.test.cjs tests/anexos.test.cjs tests/dashboard.test.cjs tests/auditoria.test.cjs
```

**Resultado da Etapa 1.6: 107 testes aprovados, sem falhas.** Os 90 testes da revisão intermediária permanecem na suíte. Foram adicionados 11 testes do módulo de anexos e seis fluxos de interface/integração, incluindo validação, remoção, persistência simulada, concorrência, quota, abortos, limpeza pendente, mudança de sessão/base, nova tentativa, continuação sem fotos, consulta, modal, painel e administração. Os testes usam armazenamento em memória e não alteram os dados do navegador do usuário.

**Conferência final em 15/11/2026:** a suíte completa foi executada novamente, com 107 aprovações e nenhuma falha. O `prettier --check` aprovou os 14 arquivos de código/HTML/CSS criados ou alterados nesta etapa, respeitando as configurações existentes. A implementação foi retomada e conferida sem adicionar recursos de etapas futuras. Nesta sessão não havia ferramenta de navegador disponível; a verificação visual manual descrita abaixo continua pendente.

Os testes de anexos executam os módulos reais com Blobs/Files do Node, mas **IndexedDB, decodificação de imagens, DOM e diálogo são simulados**. Os testes verificam assinaturas e o tratamento de sucesso/erro de `decode()`; não constituem validação de pixels ou persistência em um navegador real. O serviço nativo retornou `Computer Use native pipe is unavailable`, e o acesso ao navegador retornou `The browser access host is unavailable`. Permanecem pendentes a decodificação real de JPG/PNG/WebP, o IndexedDB real, o seletor móvel, foco/Tab nativos, inspeção do console e as quatro larguras de tela.

Os testes de cidadãos executam Web Crypto real do Node, incluindo comparação com uma derivação PBKDF2 independente. Cobrem validações, duplicidade, salt individual, ausência de senha persistida, duas contas, recarga, logout, falhas de armazenamento/API, concorrência com Web Locks, sessão inválida, envio duplicado, identificação como texto e preservação das ocorrências. DOM, navegação e eventos de interface são simulados.

Foram verificados:

- Associação pela sessão, duas contas isoladas, visitante sem proprietário, registros antigos preservados e vínculo mantido após edição administrativa.
- Indicadores pessoais dos cinco status, ordenação, filtros combinados, limpeza e estados de conta vazia, pesquisa sem resultados e armazenamento inválido.
- Redirecionamento ao login cidadão e retorno ao painel, logout, restauração pelo histórico e troca de conta durante leitura pendente sem apresentar dados da sessão anterior.
- Fluxo integrado de cadastro autenticado, painel, login/edição administrativa, consulta automática, cadastro visitante, dashboard e mapa. Nesse cenário foram gerados `OC-2026-0009` vinculado e `OC-2026-0010` sem proprietário; dashboard e mapa exibiram os dez registros, preservando os oito exemplos anteriores.
- Cadastro completo, validação, posicionamento e reposicionamento do marcador, envio duplicado e cópia de protocolo.
- Consulta vazia, protocolo inexistente, espaços, minúsculas, resposta ausente e resposta com conteúdo semelhante a HTML.
- Mapa vazio, único marcador, todos os registros, popups, registros sobrepostos e falha de biblioteca/imagens.
- Login correto/incorreto, sessão bloqueada/ausente, proteção de páginas, logout e retorno pelo histórico.
- Indicadores, tabela, filtros individuais/combinados, busca e edição por ID.
- Todos os status, resposta vazia, preservação da data de criação e atualização automática.
- Persistência em nova execução, exemplos criados uma vez, IDs/protocolos únicos, sequência legada, contador sem regressão, limite numérico e concorrência com Web Locks.
- Falhas de armazenamento, dados corrompidos e edição desatualizada sem perda silenciosa.
- Caminhos locais, links do menu, IDs únicos, labels, referências ARIA e ordem dos scripts.

**Cenário final:** no ambiente de testes, `OC-2026-0009` recebeu a descrição e a resposta exatas do roteiro. O status passou para **Em andamento**, as recebidas passaram de **3 para 2**, as em andamento de **2 para 3**, e o mapa manteve **9 marcadores** após recarga simulada.

### Correções finais

- Persistência do maior número de protocolo por ano na mesma chave, compatível com as bases anteriores.
- Verificação de edição concorrente junto à escrita, corrigindo a janela entre a consulta da versão e o salvamento.
- Avanço da data de atualização mesmo com salvamentos no mesmo milissegundo.
- Bloqueio de reposicionamento enquanto novas imagens do mapa carregam ou apresentam erro.
- Reativação correta do botão ao substituir uma consulta pendente por entrada vazia.
- Badges consistentes entre consulta e administração, mensagens padronizadas, alvos de ação maiores na tabela e remoção de estilos das antigas telas preparatórias.
- Identificação da Versão 1.0 e cópia de protocolo com orientação manual quando indisponível.

### Limite da verificação visual

Os testes de integração executam os scripts reais, mas usam substitutos de DOM, Leaflet, localStorage, sessionStorage e navegação. Não são testes de um navegador real.

A revisão básica de HTML/CSS foi realizada no código. A ferramenta de navegador retornou indisponibilidade; por isso **não foram verificados visualmente** o console, o carregamento real dos mapas ou as larguras **1920, 1366, 768 e 390 px** nesta entrega. Os recursos Leaflet/OSM tiveram verificação HTTP na Etapa 2 e continuam com as mesmas URLs e hashes de integridade.

Antes da apresentação, execute os roteiros acima em navegador real e confira cada uma das dez páginas nessas larguras. Verifique menu, acesso cidadão visível no celular, indicadores e cartões pessoais, filtros, botões, mensagens, mapas, campos e rolagem horizontal restrita à tabela administrativa. Confira também o console durante cadastro, login, logout, consulta, painel e edição.

**Resultado:** implementação funcional da V1.0 concluída e testes automatizados aprovados; liberação definitiva para apresentação acadêmica condicionada à conferência visual manual. Não se trata de uma homologação visual concluída.

## Limitações da versão local

- Os dados pertencem ao navegador e endereço atuais, não são compartilhados entre computadores e podem ser removidos pela limpeza do navegador.
- Fotografias usam IndexedDB, têm quota local e não estão incluídas no JSON de recuperação nem nos ZIPs de código. O envio com fotos exige Web Locks; sem essa API, registre sem fotografias.
- A autenticação é demonstrativa e pode ser manipulada no cliente. Não use dados pessoais reais nem este login em produção.
- Sem Web Locks, não há exclusão entre abas: use uma única aba para cadastrar/editar nesses navegadores. A garantia de concorrência entre abas depende dessa API.
- Mapas exigem internet e disponibilidade do CDN/serviço de imagens. Na edição administrativa, o formulário continua funcionando se o mapa não carregar.
- A cópia automática depende da permissão e do suporte do navegador; há orientação para cópia manual.
- Um relógio local incorreto afeta ano e datas. A data de atualização nunca recua em relação à anterior, mas não existe horário confiável de servidor.
- A inspeção visual final permanece pendente pelas limitações do ambiente, conforme descrito acima.

## Sugestões para a Versão 2.0 — não implementadas

A Etapa 1.6 entrega os anexos locais de fotografias. Não foram antecipados notificações externas, edição/exclusão de anexos após cadastro, upload administrativo, edição/exclusão de ocorrências pelo cidadão, edição de perfil ou recuperação de senha. O histórico administrativo e as notificações internas foram implementados na Etapa 1.7. A padronização geral permanece reservada à Etapa 2.1. Backup/restauração dos Blobs e armazenamento remoto permanecem fora desta entrega.

- Substituir o adaptador local por Supabase, preservando o contrato do repositório.
- Implementar autenticação real, autorização por políticas de acesso e geração transacional de protocolos no banco.
- Compartilhar os registros entre dispositivos e estabelecer recuperação/backup dos dados.
- Automatizar testes de ponta a ponta em navegadores reais, incluindo diferentes larguras e acessibilidade.

Nenhuma dessas sugestões foi implementada na V1.0.
