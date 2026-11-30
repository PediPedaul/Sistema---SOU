# Auditoria 2.0 — SOU

Data: 16/11/2026. Escopo: auditoria, correções pontuais e estabilização das funcionalidades das etapas 1.0 a 1.8.

## A. Resumo e evidências

- Referência executada antes das mudanças: **128 testes, 128 aprovados, zero falhas**.
- Resultado após as correções: **142 testes, 142 aprovados, zero falhas, zero ignorados**.
- Foram acrescentados **14 testes**, sem remover testes antigos. Dois cenários antigos de recuperação de anexos tiveram suas expectativas ajustadas à regra expressa da auditoria de preservar fotos sem vínculo comprovado; a justificativa está abaixo.
- **44 arquivos existentes analisados:** 16 scripts, 9 folhas CSS, 10 páginas HTML, 6 arquivos de teste/apoio, README e as duas configurações do Prettier. A análise combina inspeção dos módulos, testes funcionais e verificações estáticas. Os recursos locais referenciados também foram conferidos, sem alegar inspeção visual das imagens.
- Backup criado antes das modificações: **backups/antes-etapa-2.0-2026-11-16.zip**. Backups anteriores preservados.
- As correções foram preparadas em uma cópia isolada e aplicadas à pasta atual do projeto após comparação com o backup, para não sobrescrever alterações intermediárias.
- Não foram lidos, corrompidos, reinicializados ou usados em testes os dados reais do navegador. localStorage, sessionStorage e IndexedDB dos testes são substitutos em memória.

### Módulos e fluxos revisados

| Área | Arquivos principais | Verificação |
| --- | --- | --- |
| Ocorrências e persistência | storage.js, ocorrencias.js | Campos, coordenadas, protocolo, proprietário, validação, concorrência, edição, falhas e preservação dos bytes originais |
| Fotografias | anexos.js, anexos-ui.js | MIME/assinatura, decodificação simulada, limites, remoção antes do envio, transações, referências, URLs, galeria e diário de recuperação |
| Autenticação | cidadaos-storage.js, cidadao-auth.js, cidadao-ui.js | Web Crypto real no Node, duplicidade, login, logout, sessões independentes, erros e mudança de conta |
| Área pessoal | minhas-ocorrencias.js | Vínculo, filtros, indicadores, ordenação, troca de conta e estabilidade ao recuperar foco |
| Consulta | consulta.js | Normalização do protocolo, resultado inexistente, resposta, histórico, datas, fotos e descarte de carregamentos antigos |
| Mapas | mapa.js, mapa-geral.js | Eventos Leaflet simulados, seleção, reposicionamento, popups, zoom/enquadramento, falha de tiles e recuperação |
| Administração | admin.js, dashboard.js | Login, proteção demonstrativa, atendimento, histórico, anexos, gráficos, indicadores, filtros, datas, seis ordens, paginação e CSV |
| Histórico e notificações | acompanhamento.js, notificacoes-ui.js | Eventos reais, consistência das transições, leitura persistente, isolamento demonstrativo, foco, Escape e respostas assíncronas |
| Estrutura e apresentação | app.js, dez páginas, nove CSS | Recursos locais, dependências, IDs/labels/ARIA pelos testes existentes, foco e layouts por inspeção de código |

## B. Problemas confirmados e correções

| ID / gravidade | Descrição, causa e impacto | Arquivos | Tratamento |
| --- | --- | --- | --- |
| A01 — Alta | A recuperação confiava nos IDs do diário e excluía fotos sem referência. Um diário inconsistente poderia apontar para outro lote; a validação lote a lote também permitia mudanças antes de descobrir um erro posterior. | js/anexos.js | Valida todos os lotes e vínculos antes de qualquer escrita. Não exclui Blobs na reconciliação. Somente remove a pendência quando a ocorrência referencia todas as fotos e os metadados/vínculos conferem. Inconsistência ou ausência de referência preserva tudo e gera erro compreensível. |
| A02 — Média | O cadastro ignorava erros da recuperação no carregamento inicial com catch vazio. O usuário não recebia informação sobre pendências até tentar enviar fotos. | js/ocorrencias.js | Usa a mensagem visual já existente para apresentar a falha. Cadastro sem fotos continua disponível. |
| A03 — Alta | Uma ocorrência podia ter última atualização anterior à criação e ainda ser considerada válida, causando acompanhamento incoerente e possíveis falhas em edições futuras. | js/storage.js | Rejeita a inconsistência sem regravar ou reparar a base. Registros válidos continuam na leitura parcial existente. |
| A04 — Alta | O histórico validava os eventos isoladamente, mas aceitava transições incompatíveis entre si e um último status diferente do registro atual. | js/storage.js | Confere a continuidade das transições e a correspondência do último status registrado. Não infere transições anteriores ao primeiro evento, nem cria eventos retroativos. |
| A05 — Média | A assinatura de atualização do dashboard considerava somente os dados e o dia civil. Uma ocorrência que completasse sete dias durante o mesmo dia não atualizava indicador/rótulo ao recuperar foco. | js/dashboard.js | Inclui a idade efetiva das pendências na assinatura. Atualiza ao cruzar o limite e mantém os nós quando nada relevante mudou. |
| A06 — Média | A área pessoal e as notificações ordenavam strings de data. Datas válidas com fusos diferentes podiam aparecer fora da sequência real. | js/minhas-ocorrencias.js, js/acompanhamento.js | Compara os instantes com Date.parse e mantém os critérios de desempate existentes. Não altera nenhuma data armazenada. |
| A07 — Média | Uma marcação de leitura iniciada na conta A podia falhar após entrar na conta B e substituir a mensagem da central B pelo erro da operação A. | js/notificacoes-ui.js | A mensagem de erro só é aplicada à conta que iniciou a operação. Não transfere leitura nem resultados entre cidadãos. |
| A08 — Baixa | Após falha de leitura, o contador visual mostrava “—”, mas o nome acessível do sino continuava anunciando a contagem anterior. | js/notificacoes-ui.js | Atualiza o rótulo acessível para “Notificações indisponíveis”. |

Os testes dos problemas A01, A03/A04, A05, A06 e A08 falharam contra a implementação anterior às correções. Os demais cenários foram cobertos por testes específicos do fluxo corrigido. Não foram feitas alterações em HTML/CSS, credenciais, categorias, campos, mapas ou regras de edição administrativa.

### Recuperação de anexos: mudança deliberada e limites

A regra desta auditoria determina não excluir automaticamente arquivos órfãos ou inconsistentes. Portanto, uma preparação de outra execução sem referência comprovada deixa de ser apagada por inferência ao reabrir a página. É preservada para revisão e bloqueia novas tentativas com fotos enquanto essa ambiguidade existir; o usuário pode continuar sem fotografias.

Dois testes da Etapa 1.6 esperavam a exclusão dessa preparação após interrupção/falha de limpeza. Foram atualizados para exigir retenção dos Blobs, retenção do diário, preservação do localStorage e erro explícito. O cenário de interrupção após commit é testado em outro ambiente isolado e continua exigindo fotos preservadas e confirmação segura do diário. Isso não mascara regressão: torna as expectativas compatíveis com a exigência de preservação da Etapa 2.0.

O rollback imediato da tentativa atual que comprovadamente falhou ao gravar a ocorrência permanece restrito ao próprio lote recém-criado, sem atingir anexos de registros existentes. A auditoria não faz varredura destrutiva nem remoção de fotos antigas sem diário. A revisão manual de pendências não ganhou tela, reparador ou ferramenta de exclusão nesta etapa.

## C. Arquivos modificados

Produção:

- js/storage.js — coerência temporal e continuidade do histórico.
- js/anexos.js — reconciliação conservadora e validação antes da escrita.
- js/ocorrencias.js — comunicação de erro da recuperação.
- js/dashboard.js — invalidação da análise por idade efetiva.
- js/minhas-ocorrencias.js e js/acompanhamento.js — ordenação por instante.
- js/notificacoes-ui.js — erro assíncrono restrito à conta e rótulo acessível.

Testes e documentação:

- tests/storage.test.cjs, tests/anexos.test.cjs, tests/cadastro.test.cjs e tests/cidadaos.test.cjs — regressões, falhas e integração.
- tests/auditoria.test.cjs — novo: compilação dos scripts, recursos locais, dependências, leitura programática do CSV e contraste de pares de cores definidos.
- README.md — resultado atual, roteiro, política de recuperação e limitações.
- AUDITORIA-2.0.md — este relatório.

Não foram alterados chaves, versões dos armazenamentos, esquema IndexedDB, protocolos existentes ou arquivos de dados reais. As validações adicionais não corrigem conteúdo silenciosamente: inconsistências ficam preservadas e podem ser exportadas pelo mecanismo JSON existente, que não inclui os Blobs.

## D. Validação

### Testes automatizados

Comando:

    node --test --test-reporter=spec tests/storage.test.cjs tests/cadastro.test.cjs tests/cidadaos.test.cjs tests/anexos.test.cjs tests/dashboard.test.cjs tests/auditoria.test.cjs

| Item | Resultado |
| --- | --- |
| Referência antes de alterações | 128 aprovados, zero falhas |
| Depois da auditoria | 142 aprovados, zero falhas |
| Testes novos | 14 |
| Ignorados/removidos | Nenhum |
| Formatação | Prettier aplicado e conferido somente nos arquivos de código alterados/novos |
| Armazenamento real | Não utilizado nos testes |

Os novos casos incluem sete dias completados no mesmo dia; retorno de galeria pelo histórico; diário adulterado, pendências/Blobs ausentes e órfãos sem diário preservados; aviso no cadastro e continuação sem fotos; datas invertidas e transições incompatíveis; datas com offset; contador acessível após erro; marcação de leitura pendente durante troca de conta; recursos e dependências; CSV e contraste.

A suspeita de perda de resultado da galeria ao navegar e retornar não foi reproduzida no cenário simulado: o carregamento antigo é descartado e a galeria volta no pageshow. O fluxo foi mantido. Nos testes existentes dos mapas, mensagens de carregamento, sucesso, falha de tiles e recuperação continuam passando; não houve alteração nos scripts de mapas.

### CSV

Além dos testes de ordenação, filtros e exportação de todas as páginas, o arquivo é lido novamente por um parser de CSV em memória. Foram conferidos BOM UTF-8, oito colunas, acentos, aspas duplicadas, ponto e vírgula, quebras de linha dentro de campos, coordenadas e neutralização de fórmulas. Os campos privados de teste não entram no relatório. Não houve abertura em Excel nesta auditoria.

### Acessibilidade e apresentação

Compilação dos 16 scripts e existência de recursos das dez páginas e nove folhas CSS verificadas. Os testes existentes continuam cobrindo IDs, labels, ARIA, Escape, foco simulado, modais, menu e alternativa textual dos gráficos. O cálculo de contraste sobre as cores fixas conferiu os textos principais no fundo creme e os cinco badges no fundo claro: pelo menos 4,5:1; o menor badge resultou em aproximadamente 4,73:1. Isso não certifica todos os estados renderizados, sobreposições ou combinações de fundo.

Não havia ferramenta de navegador/computer-use disponível nesta sessão. Não foram executados captura de tela, console real, medição de layout, teclado nativo, leitor de tela, decodificação real de pixels ou IndexedDB real. Os testes usam DOM, Leaflet e IndexedDB simulados; Web Crypto, File e Blob são os do Node.

### Desempenho

Os cenários de foco sem mudanças continuam verificando reutilização dos mesmos nós no painel, nas notificações e no dashboard. Não foi introduzido polling. A alteração da assinatura do dashboard corrige o instante de atualização, sem exigir renderizar em todo foco. Não houve benchmark no navegador, perfil de memória ou medição de ganho de velocidade; não se afirma melhora percentual.

## E. Pendências separadas

### Problemas conhecidos que exigem intervenção/verificação

- Pendências de fotografias sem vínculo comprovado ficam preservadas para revisão. Podem impedir novo envio com fotos até revisão do armazenamento; cadastrar sem fotos continua funcionando. Não existe reparador automático ou backup completo dos Blobs.
- Os problemas reproduzidos nesta auditoria foram corrigidos. Isso não exclui defeitos não detectados, especialmente nos comportamentos de navegador que não puderam ser executados.

### Limitações da arquitetura

- Sessões e dados locais podem ser manipulados pelo console; credenciais administrativas estão no cliente; não há autorização de produção.
- Protocolos são previsíveis e a consulta/fotografias são públicas por protocolo. Usar apenas dados fictícios.
- Sem sincronização, servidor, relógio confiável ou transação atômica conjunta entre localStorage e IndexedDB.
- Sem Web Locks, permanecem limitações de concorrência. Cadastro com fotografias exige essa API.
- Limpeza do navegador, quotas ou indisponibilidade podem afetar os dados. ZIPs de código e JSON de recuperação não contêm Blobs.

### Testes manuais obrigatórios antes de homologar

- Dez páginas nas larguras 1920, 1366, 768 e 390 px: texto cortado, sobreposição, rolagem, gráficos, filtros, menu, notificações e modais.
- Console real durante cadastro, consulta, login/logout, painel, edição e exportação.
- Leaflet/tiles reais: carregamento, zoom, movimento, seleção, marcadores, popups e redimensionamento.
- Fotos reais JPG/PNG/WebP: seletor móvel, decode, persistência IndexedDB em recarga e gestão de URLs.
- Navegação Tab, Escape, retorno de foco, leitor de tela e contraste nos estados efetivamente renderizados.
- Abrir o CSV no Excel em português e conferir acentuação, datas, coordenadas e quantidade/ordem das linhas.
- Em perfil/origem descartável: várias abas, bloqueio/quota de armazenamento e navegação durante operações pendentes.

### Recomendações para a Etapa 2.1

- Homologar em navegador real antes do acabamento final.
- Consolidar o apoio dos testes de DOM/IndexedDB, mantendo os cenários e evitando uma refatoração conjunta com regras de negócio.
- Revisar comentários e trechos históricos do README conforme o comportamento atual, preservando o registro das etapas.
- Planejar separadamente o procedimento manual de preservação/revisão de Blobs, sem exclusão automática.
- Adiar mudanças de autenticação, banco, sincronização e estrutura geral para escopos explicitamente aprovados.

## F. Estado final

**Apto a iniciar a Etapa 2.1 de organização**, com os problemas reproduzidos tratados e regressão automatizada aprovada. **Não equivale a homologação completa:** navegador real, IndexedDB real, responsividade visual e Excel continuam pendentes. Nenhuma nova funcionalidade de produto foi implementada nesta auditoria.
