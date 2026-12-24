# AGENTS.md: Salvaí

Instruções e especificação para quem (pessoa ou agente de IA) for desenvolver este repositório. Este arquivo é a fonte da verdade do projeto.

**Estado atual:** etapas 1 a 3 prontas e aprovadas pelo autor. Etapa 1 (base): semestres, disciplinas e envio de arquivos. Etapa 2 (calendário), em 20/12/2026: leitura do horário e do plano com revisão, e o calendário (resultado no fim da etapa 2, seção 13). Etapa 3 (notas e presença), aprovada em 23/12/2026: abas da disciplina, notas, média e "quanto preciso", editor da regra de média, "Propor regra com IA", "Simular nota" e presença aula a aula (fim da etapa 3, seção 13). A etapa 4 (tópicos e história da matéria) não começou: tópicos, mapa mental, chat, listas, história e a tela "Hoje" ainda não existem no app.

## 1. Como trabalhar neste repositório

- Antes de codar, aponte falhas ou ambiguidades nesta especificação. A seção 15 lista as já conhecidas.
- Faça uma etapa por vez (seção 13) e espere a aprovação do autor antes da próxima.
- Explique cada decisão e conceito novo de forma simples. O autor ainda vai aprender esta stack e precisa saber defender o projeto em entrevista.
- Confira a documentação atual de cada biblioteca antes de usar. Não confie na memória sobre versões e APIs.
- Dê feedback direto e crítico.
- **Commits e pull requests nunca têm IA como autora ou coautora.** Sem linha `Co-Authored-By` e sem assinatura de ferramenta.
- Mudou comportamento, modelo de dados ou decisão: atualize este arquivo no mesmo commit.
- Não adicione dependência sem dizer para que serve e qual a alternativa.
- Não implemente o que está fora de escopo, mesmo que pareça fácil.
- **As seções em inglês no fim deste arquivo são geradas automaticamente pelo Next** (`next dev`), entre marcadores de comentário HTML `BEGIN`/`END` com os nomes `nextjs-agent-rules` e `nextjs-agent-upgrade`. **Não edite nada entre esses marcadores**: o `next dev` reescreve o bloco. Ficam no Git para a árvore não aparecer sempre modificada. Para desligar: `agentRules: false` e `experimental.agentUpgrade: false` no `next.config.ts` (o `next dev` então apaga os blocos).
- **Nunca escreva o texto literal desses marcadores em outro lugar deste arquivo.** O `next dev` procura a primeira ocorrência e substitui tudo dali até o marcador `END` pelo bloco dele: já apagou quase todo este arquivo uma vez.
- Antes de cada commit, confira `git diff --staged --stat` e veja se não entrou nada inesperado.

**Regras fixas, para todo pedido** (decididas pelo autor; valem mesmo que o pedido não as repita):

- Não ler, imprimir, copiar nem commitar `.env` ou `.env.local`.
- Nunca copiar, abrir, listar nem usar `data/` e `data-backup/`. Só banco inventado, em pasta temporária nova.
- Nenhuma chamada real de IA, e nunca rodar `ai:check` nem `ai:measure`: quem roda é o autor.
- Não dar push nem perguntar sobre push.
- Todo pedido termina com um relatório curto: o que foi feito, o que não foi e o que decidiu sozinho.

## 2. Produto

O estudante envia os arquivos da faculdade e a IA organiza tudo por semestre e disciplina. O usuário confirma o que a IA leu antes de salvar.

**Problema:** documentos, datas e dúvidas ficam espalhados entre pastas e conversas de chat. Ferramentas como Notion e Obsidian exigem que o próprio aluno organize.

**Nome:** Salvaí (repositório `salvai`, sem acento). O amigo nerd que salva antes da prova, e também o lugar onde se salva o material.

**Idioma:** interface, documentação, mensagens de commit e textos gerados pela IA em português do Brasil. **Código em inglês** (nomes de arquivos, variáveis, funções, tabelas, chaves de JSON e comentários).

### Escopo da versão 1

Arquivos aceitos no início: **somente PDF e imagem (JPEG, PNG e WebP)**, com **até 20 MB** cada. Outros formatos (PowerPoint, Word, HEIC etc.) são recusados com um aviso claro. O tipo é conferido pelos primeiros bytes do arquivo (assinatura), não pela extensão.

Semestres, disciplinas, envio de arquivos, calendário, notas, tópicos, mapa mental, chat por disciplina, resolução de listas e história da matéria.

### Fora da versão 1

Login e vários usuários (previstos para depois, com colegas), gravação e transcrição de aulas, aplicativo de celular, projetos pessoais e estágio, orquestração de vários agentes.

### Princípios (não negociáveis)

1. Nada que a IA extraiu é salvo sem confirmação.
2. Toda data e regra mostra de qual arquivo veio e pode ser editada.
3. Contas de média são feitas por código, nunca pela IA.
4. O aplicativo continua utilizável quando a IA falha: tudo tem cadastro manual.

## 3. Histórias de usuário

O ator principal é o estudante. A IA e o relógio do sistema são atores de apoio.

| ID | Como estudante, quero... | Aceite | Etapa |
| --- | --- | --- | --- |
| US01 | criar um semestre e suas disciplinas | aparecem no menu e persistem | 1 |
| US02 | enviar um arquivo a uma disciplina | consigo abrir o arquivo depois | 1 |
| US03 | enviar o print do horário | as aulas aparecem no calendário após eu confirmar | 2 |
| US04 | enviar o plano de ensino | provas e pesos aparecem para revisão, com a página de origem | 2 |
| US05 | corrigir o que a IA leu | nada é salvo sem minha confirmação | 2 |
| US06 | cadastrar a regra de média | a média bate com o cálculo manual | 3 |
| US07 | saber quanto preciso tirar | vejo a nota mínima ou o aviso de que não dá | 3 |
| US08 | enviar material de uma aula passada | ele entra na data da aula, não na do envio | 4 |
| US09 | ler a história da matéria | vejo, aula a aula, o que foi dado e como se liga ao anterior | 4 |
| US10 | navegar pelo mapa mental | clico num tópico e abro conceito e materiais | 5 |
| US11 | perguntar sobre a matéria | a resposta cita o arquivo e a página | 6 |
| US12 | praticar com uma lista | respondo antes de ver o gabarito e o tópico é atualizado | 6 |
| US13 | revisar cartões criados a partir dos meus erros | vejo os cartões que vencem hoje | 7 |
| US14 | ser avisado antes do prazo de uma entrega | o aviso aparece antes do prazo | 8 |
| US15 | ver provas e aulas no Google Agenda | os eventos aparecem na minha agenda | 9 |
| US16 | convidar um colega | ele usa o app sem ver os meus dados | 10 |

### Requisitos não funcionais

- Trocar o provedor de IA sem mexer no restante do código.
- Funcionar sem IA para cadastro, calendário e notas.
- Não perder dados: exportar e importar uma cópia de segurança.
- Mostrar quando um arquivo está em processamento ou falhou.

## 4. Stack e decisões

TypeScript do começo ao fim, em um único projeto Next.js.

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Aplicação | Next.js (React) + TypeScript | Telas e rotas de servidor no mesmo projeto |
| Interface | Tailwind CSS + shadcn/ui | Componentes prontos e consistentes |
| Mapa mental | React Flow (`@xyflow/react`, MIT) + dagre, previstos para a etapa 5 e ainda não instalados | Nós clicáveis e arrastáveis, com posicionamento automático |
| Calendário | Componentes próprios (`src/components/calendar/`), com a montagem em funções puras (seção 7.5); sem FullCalendar | Visões de mês e semana sem dependência nova |
| Banco | SQLite + Drizzle ORM, driver better-sqlite3 | Arquivo local, sem servidor para configurar |
| Arquivos | Pasta local | Basta para um usuário |
| IA | Interface própria; começar pela camada gratuita do Gemini | Lê PDF e imagem; permite trocar de provedor |
| Validação | Zod | Rejeitar resposta da IA fora do formato |
| Testes | Vitest; nos testes de componente, jsdom e Testing Library; no navegador, Playwright | Principalmente o cálculo de notas; os componentes com comportamento próprio (como o campo de data) também; e os fluxos principais, do clique ao banco |
| Pacotes | npm | Já vem com o Node; uma ferramenta a menos para instalar |

**Tipos do Node:** `@types/node` acompanha a versão do Node em uso (22). O Vitest 5 não aceita os tipos do Node 20 que o template trazia.

**Alternativa descartada:** FastAPI (Python) com React. Exigiria manter dois projetos, e o mapa mental roda no navegador de qualquer forma. Só compensa se surgir processamento que dependa de bibliotecas Python.

**Cache Components desligado.** O template do Next 16 liga `cacheComponents` (e `partialPrefetching`, que depende dele). Desligados: o app é local e de um usuário só, o cache não ganha nada e exigiria `<Suspense>` ou `"use cache"` em toda leitura de dados. Dá para religar depois (por exemplo, na hospedagem da etapa 10), revendo as telas que leem dados.

**Driver do SQLite:** o driver é a ponte que executa o SQL montado pelo Drizzle no arquivo do banco. Escolhido o `better-sqlite3`, maduro, síncrono e com FTS5 incluso. Alternativa: `node:sqlite`, que já vem no Node e dispensa dependência, mas ainda é experimental. Trocar custa pouco, porque só o arquivo de conexão conhece o driver.

**Usar versões estáveis.** Versões conferidas em 09/12/2026: Next 16.5, React 19.3, Tailwind 4.3, Drizzle ORM 0.45 (a 1.0 ainda está em beta), drizzle-kit 0.31, better-sqlite3 13, Zod 4 e Vitest 5. O Next 16 exige Node 20.9 ou mais novo. Conferir de novo antes de instalar.

### Convenções do banco

- **IDs em UUID texto**, não números sequenciais: não dá para adivinhar `/materials/42` quando houver vários usuários, e não dependem do banco.
- **Datas sem hora** (aula, prova) como texto `YYYY-MM-DD`. **Instantes** (data de envio) como número em milissegundos UTC. Evita a prova aparecer um dia antes por causa do fuso.
- **Chaves estrangeiras ligadas em toda conexão** (`PRAGMA foreign_keys = ON`). No SQLite elas vêm desligadas por padrão.
- **Modo WAL e uma única conexão** reaproveitada, porque o servidor de desenvolvimento recarrega o código.
- **`await connection()` (de `next/server`) na camada de acesso ao banco, num lugar central.** O better-sqlite3 é síncrono e o Next não percebe que a página lê dados; sem isso, ele pode pré-renderizar a página no `npm run build` e mostrar para sempre os dados daquele momento. `connection()` avisa que a resposta depende da requisição. Conferir no `npm run build` que as rotas com dados saem como dinâmicas (`ƒ`), não estáticas (`○`).
- **Migrações versionadas** com `drizzle-kit generate` e `migrate`, nunca `push`. Cada mudança vira um arquivo SQL no Git.
- **Conferir toda migração que recria tabela.** Para mudar coluna ou chave, o SQLite exige recriar a tabela, e o `drizzle-kit` gera isso contando com `PRAGMA foreign_keys=OFF`, que **não faz nada** dentro da transação em que o migrador roda. Uma tabela apontada por outra com `RESTRICT` não pode ser apagada enquanto tiver linhas ligadas, e uma coluna nova obrigatória precisa vir de algum lugar. Nesses casos o SQL é editado à mão (com um comentário no topo dizendo por quê), o resultado continua igual ao snapshot (`db:generate` responde "No schema changes") e um teste em `tests/db/migrations.test.ts` aplica a migração num banco com dados da versão anterior. Exemplo: `0002_stage2_same_term_sources`. **Quando a mudança só acrescenta colunas, não recrie a tabela:** o SQLite aceita `ALTER TABLE ... ADD coluna ... CONSTRAINT "nome" CHECK(...)`, e nenhuma linha é tocada; o `drizzle-kit` recria mesmo assim, porque os `CHECK` do esquema são da tabela. Exemplo: `0006_stage3_grades_attendance`.
- **Migrações rodam por comando** (`npm run db:migrate`), não sozinhas ao iniciar o app. É explícito: o banco só muda quando o autor manda.
- Cada etapa cria só as tabelas que usa.
- **Nomes de coluna em `snake_case` no banco e `camelCase` no TypeScript**, pela opção `casing: "snake_case"` do Drizzle, ligada igual em `drizzle()` e no `drizzle.config.ts`.
- **Chaves estrangeiras com `ON DELETE RESTRICT`**: o próprio banco impede apagar disciplina com material e **semestre com qualquer disciplina, mesmo sem material** (ou com material). Na prática, só se apaga semestre vazio; a disciplina é apagada por uma função que antes solta os arquivos (seção 8).
- **Regras simples também no banco**, além do Zod: `CHECK` de fim depois do início no semestre e índices únicos de nome (abaixo). Desde a etapa 2, também o formato das datas (`YYYY-MM-DD`, por `GLOB`) e das horas (`HH:MM`), os valores permitidos de tipo e estado e a disciplina obrigatória ou proibida por tipo de evento. Os `CHECK` têm nome, que aparece na mensagem de erro (`CHECK constraint failed: events_course_by_kind`).
- **Toda data só entra no banco depois de validada por `toDayNumber()`** (`src/domain/calendar-date.ts`), porque o `CHECK` só confere o formato e aceitaria 31/02. Nos formulários, isso acontece nos esquemas Zod (`isRealDate()`, em `src/domain/calendar-date.ts`); a leitura da IA (passo 6 da etapa 2) usa os mesmos esquemas.
- **Nomes únicos sem diferença de maiúscula, acento e espaços:** coluna `name_key`, calculada no código por `nameKey()` (`src/domain/name-key.ts`: tira espaços das pontas, junta espaços repetidos no meio, remove acentos e põe em minúsculas). Índices únicos `terms(user_id, name_key)` e `courses(term_id, name_key)`. O `name` guarda o nome original sem os espaços das pontas, e é ele que a tela mostra. Toda gravação de nome passa por `nameFields()`, que devolve os dois juntos.
- **Dono pelo caminho**: `terms` tem `user_id`; disciplina e material chegam ao usuário pelo semestre, sem coluna `user_id` repetida. A coluna `term_id` só se repete (em horários, eventos e avaliações) quando serve a uma chave estrangeira composta, como a do item abaixo.
- **A disciplina de um material é do mesmo semestre, garantido pelo banco:** índice único `courses(id, term_id)` e chave estrangeira composta `materials(course_id, term_id)` → `courses(id, term_id)`. Material sem disciplina (`course_id` vazio) não passa por essa checagem, como o horário e o calendário acadêmico.
- **Disciplina e arquivo de origem do mesmo semestre, garantido pelo banco,** em horários (`schedule_slots`), eventos e avaliações: cada um tem `term_id` e duas chaves compostas, `(course_id, term_id)` → `courses(id, term_id)` e `(source_material_id, term_id)` → `materials(id, term_id)`. Um horário não pode citar o print do horário de outro semestre.
- **Usuário único sem duplicar:** `getCurrentUser()` busca e cria o usuário numa única transação síncrona (`behavior: "immediate"`), sem `await` no meio. O better-sqlite3 recusa transação com função `async`, então um `await` ali vira erro, não uma corrida silenciosa.
- **Migração esquecida vira mensagem clara**: ao abrir a conexão, o app compara as migrações do repositório com as aplicadas e, se faltar alguma, pede `npm run db:migrate`.
- **Acesso ao banco:** `src/db/open.ts` abre a conexão sem saber do Next (serve para testes e scripts); `src/db/index.ts` expõe `getDb()`, o único caminho das telas, ações e rotas até o banco, que chama `connection()` e confere o `Host` do pedido (seção 6); e `sharedDb()`, a mesma conexão sem `connection()`, só para o que roda fora de um pedido (o processador da IA). Migrações ficam em `src/db/migrations/`.

### Provedor de IA e privacidade

- **Escolhido: Gemini, camada gratuita, pelo SDK oficial `@google/genai`.** A chave é criada pelo autor no Google AI Studio e fica só no `.env` (`GEMINI_API_KEY`; o `.env.example` traz o nome sem valor). Nunca no navegador nem no repositório.
- **Conferido em 10/12/2026 e de novo em 20/12/2026, no passo 11** (documentação em `aistudio.google.com/docs`; os endereços antigos `ai.google.dev/gemini-api/docs` redirecionam para lá). Conferir de novo antes de mexer no provedor:
  - SDK `@google/genai` 3.9.0 (no passo 11, instalado o 3.12.0; o que mudou está no item "Revisto em 20/12/2026", abaixo), exige Node 22 ou mais novo (o projeto já usa 22). O pacote antigo `@google/generative-ai` está descontinuado. O SDK recomenda a Interactions API (`ai.interactions.create()`) para código novo. A página da Interactions API diz que ela está **estável (GA) desde junho de 2026**; o `generateContent` passou a ser chamado de legado, mas continua suportado.
  - Modelos estáveis com camada gratuita: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite` e `gemini-3.1-flash-lite`. O modelo fica numa variável (`GEMINI_MODEL`, padrão `gemini-3.8-flash`), para trocar sem mexer no código; desde o passo 15, ela aceita uma lista na ordem de preferência, com troca automática (item "Lista de modelos", abaixo). Os limites gratuitos (pedidos por minuto e por dia) não estão na documentação: aparecem no painel do AI Studio do projeto. A cota diária zera à meia-noite do horário do Pacífico (madrugada no Brasil). **Medido pelo autor em 20/12/2026:** 20 pedidos por dia no `gemini-3.8-flash` (o 429 dizia "limit: 20 requests per day").
  - **Conta da cota diária:** cada clique em "Propor regra com IA" gasta 1 chamada, sem nova tentativa; cada leitura gasta 1, mais 1 se a resposta vier fora do formato (e cada nova tentativa depois de um erro de rede ou servidor pode gastar mais uma); o `ai:check` gasta 4, o `ai:measure` 4 e o `ai:measure -- --regras` 5. Com uma lista de modelos (passo 15), cada troca é mais uma chamada, mas na cota do outro modelo: a cota é por modelo. Com 20 por dia, **evitar rodar o `ai:measure` (ou o `ai:check`) e leituras reais no mesmo dia.**
  - PDF: até 1.000 páginas e 50 MB. Imagens: JPEG, PNG e WebP aceitos. Pedido com arquivo embutido (base64): no máximo 20 MB no total, e o base64 aumenta o arquivo em um terço; acima disso, só pela Files API (gratuita, guarda o arquivo por 48 horas, esperar o estado `ACTIVE` antes de usar). **A etapa 2 não usa a Files API:** a leitura com IA aceita arquivos de até 14 MB, embutidos no pedido (14 MB viram uns 18,7 MB em base64, sobrando espaço para as instruções e o esquema). Acima disso, a tela diz "grande demais para leitura automática; cadastre à mão". A Files API entra quando fizer falta.
  - Saída estruturada: JSON Schema (um subconjunto), gerado do Zod por `z.toJSONSchema`. Vai só o formato, sem limites: limites demais fazem a API recusar o pedido com 400 (confirmado em 20/12/2026, passo 11 da seção 13). O Zod confere os limites na resposta.
  - Erros: 429 (limite), 500 e 503 pedem nova tentativa com espera crescente e um pouco de aleatoriedade; 400, 402 e 403 não devem ser repetidos. A documentação não promete um tempo de espera na resposta do 429. Na prática, a mensagem traz "Please retry in 11h4m11s" e, no limite diário, "per day" (passo 14).
  - **Lista de modelos (passo 15).** `GEMINI_MODEL=gemini-3.8-flash,gemini-helium`: em ordem de preferência; espaços em volta são ignorados, nomes vazios e repetidos descartados (`modelList()`, `src/config.ts`); um nome só funciona como antes, vazio é `gemini-3.8-flash`. Quem troca é o próprio `GeminiAiProvider`, dentro da mesma chamada e antes da fila:
    - **Troca** quando o modelo bate o limite diário (`AiDailyLimitError`) ou responde 503 (sobrecarregado). **Não troca** em nenhum outro erro: chave recusada, 400 (inclusive esquema recusado: é reportado, nunca pulado em silêncio), 429 por minuto, 500, rede, ou resposta fora do formato (essa é conferida depois, pelo Zod). O esquema enviado é o mesmo para todos os modelos.
    - **Modelos sem cota, só na memória do processo:** quem bateu o limite diário fica de fora até a espera que o Google informou (ou por 1 hora, `DAILY_LIMIT_DEFAULT_SKIP_MS`, se ele não disse) e é pulado sem chamada. Reiniciar o app zera a lista. O 503 não é lembrado: a próxima leitura começa de novo pelo primeiro modelo.
    - **Ninguém respondeu:** se algum modelo estava só sobrecarregado, o erro é o 503 (`server`), e a fila espera e tenta de novo (pulando os sem cota). Se todos estão sem cota, falha com o limite diário de sempre, com a **menor** espera conhecida entre eles (os que vieram sem espera ficam fora da conta; sem nenhuma, a mensagem sai sem o número).
    - O limite de tempo de 120 s (`callAi()`) vale para a chamada inteira, com todas as trocas.
    - **Qual modelo respondeu:** cada pedido tem `onAttempt` (`AiRequest`), que o provedor chama a cada modelo tentado, com o nome, o resultado (`answered`, `daily_limit`, `skipped_daily_limit`, `overloaded`, `failed`) e o código HTTP; o texto vem de `describeAttempt()` (`src/ai/provider.ts`). O processador põe isso no log do servidor com o ID e o fluxo da leitura; o `ai:check` no fim de cada linha de chamada; o `ai:measure` em cada arquivo. **O nome do modelo não vai para o banco.**
  - **Novas tentativas só pela nossa fila.** O SDK repete pedidos sozinho, de dois jeitos diferentes, conferidos no código da versão 3.9.0 (`dist/node/index.mjs`):
    - `generateContent` usa o `p-retry` só quando há `httpOptions.retryOptions`; sem essa opção, faz uma chamada só. `attempts: 1` também desliga (ele passa `retries: attempts - 1` ao `p-retry`).
    - A Interactions API **não usa o `p-retry`**: tem um laço próprio que, por padrão, repete até 4 vezes os códigos 408, 409, 429 e 5XX e erros de conexão. Desliga com `maxRetries: 0` nas opções de cada pedido (o SDK traduz para `attempt-count-backoff` com zero repetições, e o laço devolve o erro na primeira falha).
    - A Interactions API também tem a "continuação automática" (`automatic_continuation`, ligada por padrão): se a conexão cai no meio da resposta, ela faz novos pedidos para continuar. Desligar com `automatic_continuation: false`, para que toda nova tentativa passe pela fila.
- **Revisto em 20/12/2026 (passo 11),** na documentação e no código do SDK 3.12.0:
  - **Modelos:** a página de modelos traz um modelo mais novo (`gemini-helium`, usado nos exemplos), e o `gemini-3.8-flash` passou a ser "a geração anterior do Flash", ainda estável e com camada gratuita. O padrão continua `gemini-3.8-flash`, como pedido pelo autor; trocar é só mudar `GEMINI_MODEL`.
  - **Pedido:** `ai.interactions.create(params, options)`. O arquivo vai como bloco `{ type: "document" | "image", data: <base64>, mime_type }` em `input`; um pedido só de texto vai como um bloco `{ type: "text", text }`, sem documento; as instruções em `system_instruction` (texto); a saída estruturada em `response_format: { type: "text", mime_type: "application/json", schema }`. A resposta traz `status` (`completed`, `failed`, `incomplete`...) e `output_text`.
  - **Opções do SDK:** `maxRetries: 0` e `signal` vão no segundo argumento. Confirmado no código que `maxRetries: 0` vira zero repetições. `automatic_continuation` é lido e retirado dos parâmetros pelo próprio SDK, antes do pedido.
  - **Guardar a conversa:** a Interactions API guarda cada pedido e resposta por 1 dia na camada gratuita (`store`, ligado por padrão). Mandamos `store: false`: o app não usa a conversa guardada.
  - **Erros:** o corpo traz `{"error": {"code": ...}}` com códigos em `snake_case` (401 `authentication`, 403 `permission_denied`, inclusive chave vazada e bloqueada, 404 `model_not_found`, 429 `rate_limit_exceeded` ou `quota_exceeded`, 500 `api_error`, 503 `service_unavailable`, 504 `deadline_exceeded`). O SDK lança erros com `.status`; conexão, tempo esgotado e cancelamento chegam sem `.status`.
  - **Campo que pode ser vazio:** a página de saída estruturada descreve só a lista de tipos (`{"type": ["string", "null"]}`). Ela não menciona `nullable` e não mostra `anyOf` com `null`, que é o que o `z.toJSONSchema` gera. O esquema enviado usa a lista de tipos (item "HTTP 400" do passo 11, seção 13).
  - **Limites do esquema:** `minItems` e `maxItems` são obedecidos, e `maxLength` e parecidos são retirados sem erro. `anyOf` é aceito, desde que não haja `type` ao lado. Esquema com estados, ramos ou profundidade demais é recusado com 400, sem números publicados; o comentário do SDK cita "`maxItems` grande em listas aninhadas" como exemplo, e a página diz que limites numéricos também aumentam os estados. Não diz o que acontece com `default`, nem se a lista de tipos vale para objetos, nem se `null` pode estar num `enum`.
- **Privacidade (termos da camada gratuita):** o Google usa o conteúdo enviado e as respostas para melhorar seus produtos, e revisores humanos podem ler. Os termos dizem para não enviar informação sensível, confidencial ou pessoal à camada gratuita, exigem 18 anos ou mais e descrevem a API como uso de desenvolvedor, não de consumidor. O Brasil está entre os países atendidos. Por isso: aviso de privacidade na primeira vez que a IA é usada e uma linha fixa no diálogo ("o arquivo vai para o Google"); o autor recorta a matrícula dos prints antes de enviar.
- Limite estourado e falhas temporárias seguem as regras da seção 11.

## 5. Execução e segurança

### Onde roda

Na primeira versão, **só no notebook do autor**: o app é iniciado por um comando e aberto em `localhost`. É grátis, simples, e arquivos e banco não saem da máquina (exceto o que é enviado ao provedor de IA).

### Cuidados obrigatórios

- **Nunca publicar na internet sem login.** Quem achasse o endereço veria os documentos e gastaria a cota de IA.
- **Login e HTTPS ainda serão feitos, na etapa 10**, junto com a hospedagem e os colegas. Rodando só em `localhost`, não são necessários.
- **Aceitar conexões só do próprio notebook** (`next dev -H 127.0.0.1` e o equivalente em `next start`), já nos scripts do `package.json`. Importa principalmente na rede da faculdade.
- **Fazer cópia da pasta `data/`.** Ela fica fora do Git. Enquanto não houver exportação pelo app, copiar à mão, **com o app parado**: em modo WAL, as últimas gravações podem estar no `salvai.db-wal`, e copiar com o app aberto pode dar uma cópia incompleta.
- **A pasta `data/` precisa de um sistema de arquivos com hard links** (ext4, btrfs, XFS, APFS, NTFS). FAT e exFAT, comuns em pendrives e cartões, não servem: o armazenamento usa `link()` para gravar com segurança e mostra uma mensagem clara se não puder.
- **Vercel e hospedagens sem disco persistente não servem para este desenho:** o app usa SQLite e uma pasta local.

### Depois

Acesso pelo celular fica para mais tarde. Uma opção é o Tailscale (rede privada, com o notebook ligado), sem mudar o código.

## 6. Organização do código

```
src/
  app/            rotas e telas (Next.js): page.tsx, layout.tsx, route.ts, ícones
  actions/        Server Functions dos formulários, um arquivo por assunto
  components/
    ui/           componentes do shadcn (gerados por `npx shadcn add`)
    layout/       moldura das telas: menu lateral, cabeçalho
    forms/        peças comuns de formulário (campo, erro, diálogos de editar e de apagar)
    <assunto>/    componentes de um assunto: terms/, courses/, materials/, calendar/, readings/
    brand/        marca na interface (ilustração do Toni)
  services/       casos de uso (ex.: envio de material), sem saber de HTTP
  domain/         regras puras: média, status de tópico, geração de aulas
  db/             esquema Drizzle, migrações e consultas
  storage/        interface de armazenamento de arquivos
  http/           proteções e respostas das rotas de servidor
  lib/            utilidades de interface (formatar datas e tamanhos, `cn`)
  hooks/          hooks React reaproveitáveis
  instrumentation-client.ts  roda no navegador antes do roteador do Next (ouvinte do "Voltar", seção 7.3)
  config.ts       leitura das variáveis de ambiente
  ai/             (etapa 2) interface do provedor, implementações e um arquivo por fluxo
  search/         (etapa 6) interface de busca (FTS5)
public/brand/     só os arquivos da marca que alguma tela usa (exceção: poses do Toni reservadas, seção 16)
tests/            espelha src/: tests/<pasta>/<arquivo>.test.ts
tests/browser/    fluxos principais no Chrome (Playwright): <assunto>.spec.ts
.github/workflows/ci.yml  conferência automática no GitHub (seção "Comandos")
scripts/          comandos rodados à mão pelo autor (ai:check, ai:measure)
scripts/docs-prints/  gera as telas do README (docs:prints)
docs/testes.md    roteiros à mão e detalhes dos comandos que usam a IA
docs/img/         imagens do README; as telas são geradas, não editadas à mão
data/             banco e arquivos enviados (fora do Git)
```

**Onde cada arquivo vai:**

- **Rota ou tela nova:** `src/app/`, seguindo a URL. A tela só junta dados e componentes; regra vai para `domain/` ou `services/`.
- **Formulário que muda dados:** a Server Function em `src/actions/<assunto>.ts` (com `"use server"`, exportando só funções assíncronas); tipos e auxiliares comuns em `src/actions/form-state.ts`, sem `"use server"`, porque tudo o que um arquivo `"use server"` exporta vira função chamável pelo navegador.
- **Componente:** de um assunto, em `components/<assunto>/`; usado em vários assuntos, em `layout/` ou `forms/`. Nunca solto na raiz de `components/`. `ui/` só muda pelo `shadcn add` ou para ajustar cor aos tokens.
- **Caso de uso** (passos com banco e armazenamento, recebidos como parâmetros): `src/services/`. **Regra pura**, sem banco nem rede: `src/domain/`. **Consulta ao banco:** `src/db/<assunto>.ts`.
- **Teste:** `tests/` com o mesmo caminho da pasta testada (`src/services/x.ts` → `tests/services/x.test.ts`); rotas de servidor (`src/app/api/`) em `tests/api/` e ações (`src/actions/`) em `tests/actions/`. Auxiliares de teste em `tests/helpers/`.
- **Teste de página e layout:** em `tests/app/`, chamando a função da página com `params` e um banco de teste, sem servidor.
- **Teste de componente:** `tests/components/<pasta>/<arquivo>.test.tsx`, com `// @vitest-environment jsdom` na primeira linha (os outros testes rodam em Node, mais rápidos). Renderiza com `@testing-library/react` e confere o que o formulário enviaria (o `input` com `name`).
- **Teste no navegador:** `tests/browser/<assunto>.spec.ts`, com o `test` de `tests/browser/app.ts` (nunca o do Playwright direto). Roda a 1280 e a 390 px.
  - **Cada teste tem o próprio app:** pasta temporária nova, migrações de verdade (`npm run db:migrate`), `next start` numa porta livre de `127.0.0.1` e a pasta apagada no fim. As variáveis passadas ali valem mais que o `.env` e o `.env.local`, então os dados, a chave e o provedor do autor nunca entram; o teste só continua se o app disser que está com o provedor de demonstração.
  - **Erro de página ou do console reprova o teste,** mesmo que ninguém o procurasse. A exceção é o 409, com que o servidor pergunta antes de enviar.
  - **Cobre:** semestre montado à mão, semestre vazio começando pelo horário, notas, simulação e presença, arquivos (enviar, repetir, renomear, mover, apagar), leitura do plano com a regra proposta, leitura do horário, "Sair sem salvar?", cancelar leitura, o envio com a IA desligada, o aviso de privacidade e o uso pelo teclado.
  - **Procure os elementos pelo nome acessível** (`getByRole`), como o estudante e o leitor de tela.
- **Teste que falha uma vez tem uma causa:** sem nova tentativa automática (`retries: 0`).
- **Teste não espera por tempo fixo.** Um `setTimeout` de "deve bastar" falha com o computador ocupado: espere o próprio evento (como `goBack()`, em `tests/helpers/leaving.ts`), use `vi.waitFor()` ou os timers falsos.
- **Arquivo da marca:** em `public/brand/` só quando uma tela o usar; ícones do navegador ficam em `src/app/`.

- `domain/` não importa banco, rede nem React. É a parte mais testada.
- Telas não chamam o provedor de IA nem o banco direto do navegador.
- IA, armazenamento e busca ficam atrás de interfaces, porque vão mudar.
- Uma pasta só é criada quando tiver código. Nada de interfaces vazias "para depois".
- Arquivos enviados são salvos no disco com o ID do material, **nunca com o nome original** (um nome como `../../.env` escreveria fora da pasta). O nome original fica só no banco.
- Envio de arquivo por rota de servidor (`POST /api/materials`), não por Server Action, que tem limite padrão de 1 MB por requisição.
- **Toda rota de servidor que muda dados confere a origem do pedido** (`isLocalSameOriginRequest`, em `src/http/same-origin.ts`). O Next só faz isso nas Server Actions; sem a checagem, qualquer site aberto no navegador poderia enviar arquivos para `127.0.0.1:3000`. Aceita só `Host` local (`127.0.0.1`, `localhost`, `[::1]`), conferido sempre, com ou sem `Origin`: isso barra DNS rebinding (um domínio de fora que aponta para `127.0.0.1` ainda manda o próprio nome no `Host`). Se vier `Sec-Fetch-Site`, precisa ser `same-origin`; se vier `Origin`, precisa ser o próprio servidor. Pedido sem `Origin` e sem `Sec-Fetch-Site` (curl na própria máquina) passa, desde que o `Host` seja local. **Na etapa 10 (hospedagem), trocar a lista de hosts pelo domínio real.**
- **Páginas e Server Actions também recusam `Host` de fora,** com a mesma conferência (`isLocalHost()`), num lugar só: `getDb()` (`src/db/index.ts`), por onde todas passam. O pedido recebe erro 500 (a página "Algo deu errado", sem nenhum dado), e o terminal diz o motivo. Página ou ação nova que não use `getDb()` não tem essa proteção.
- **Não criar `proxy.ts`** (o antigo middleware) sem configurar `experimental.proxyClientMaxBodySize`. Com proxy, o Next lê no máximo 10 MB do corpo por padrão e **corta o resto sem dar erro**, o que corromperia arquivos maiores. Rotas de servidor sem proxy não têm limite documentado; o limite de 20 MB é conferido pelo próprio código.
- **Arquivo repetido:** o `POST` envia o arquivo; se o hash SHA-256 já existir para o usuário, o servidor responde **409** com o material repetido e não salva nada. A tela pergunta e, se o usuário quiser, reenvia com `allowDuplicate=true`. O hash não é calculado no navegador.
- **Ordem da gravação:** primeiro o arquivo no disco, depois a linha no banco. Se o banco falhar, o arquivo é apagado. Assim não sobra arquivo sem registro nem registro sem arquivo.
- Código em inglês, usando os nomes do glossário abaixo.

### Glossário (especificação → código)

| Especificação | Código |
| --- | --- |
| Usuário | `User` |
| Semestre | `Term` |
| Disciplina | `Course` |
| Horário | `ScheduleSlot` |
| Aula | `Lesson` |
| Evento | `Event` |
| Avaliação | `Assessment` |
| Material | `Material` |
| Página | `Page` |
| Tópico | `Topic` |
| Conversa, Mensagem | `Conversation`, `Message` |
| Dúvida | `Question` |
| Tentativa | `Attempt` |
| Flashcard | `Flashcard` |
| Tarefa | `Task` |
| Tarefa da IA | `AiJob` |
| Regra de média | `GradingRule` |

### Comandos

Requisitos: Node 22.9 ou mais novo da linha 22 (o Next 16 exige 20.9 ou mais novo; os tipos `@types/node` seguem o 22) e npm, que vem com o Node. A pasta `data/` precisa de um sistema de arquivos com hard links (seção 5).

| Comando | Para quê |
| --- | --- |
| `npm install` | Instala as dependências (compila o better-sqlite3 na primeira vez) |
| `cp .env.example .env` | Cria a configuração local: `DATA_DIR` (pasta do banco e dos arquivos, padrão `./data`), `MAX_UPLOAD_MB` (até 20) `AI_PROVIDER` (vazio: sem IA; `gemini`: provedor real; `fake` só para teste manual, passo 10 da etapa 2), `GEMINI_API_KEY` (a chave do AI Studio, só no `.env`) e `GEMINI_MODEL` (vazio: `gemini-3.8-flash`; aceita uma lista separada por vírgula, passo 15) |
| `npm run db:migrate` | Cria ou atualiza o banco em `DATA_DIR/salvai.db`, com a mesma ordem do app: ambiente, `.env.local`, `.env`. Rodar na primeira vez e depois de cada `git pull` que trouxer migração |
| `npm run dev` | Servidor de desenvolvimento em http://127.0.0.1:3000, recarrega ao salvar |
| `npm run build` e `npm start` | Versão otimizada, também só em `127.0.0.1:3000`. Conferir no `build` que as rotas com dados saem como `ƒ` |
| `npm test` | Roda todos os testes uma vez (Vitest) |
| `npm run test:watch` | Testes que rodam de novo a cada arquivo salvo |
| `npm run test:browser` | Gera a versão otimizada e roda os testes no navegador (menos de 1 minuto depois do build). Precisa do Google Chrome instalado; não baixa navegador. Numa falha, o registro fica em `test-results/` e abre com `npx playwright show-trace` |
| `npm run docs:prints` | Gera a versão otimizada e as nove telas do README em `docs/img/` (menos de 1 minuto). Precisa do Google Chrome. Regras no item "Telas do README", abaixo |
| `npm run lint` | Confere o código com o ESLint |
| `npm run typecheck` | Gera os tipos das rotas do Next e confere o TypeScript |
| `npm run ai:check` | Confere o Gemini de verdade, à mão: duas chamadas por fluxo (com e sem o esquema), com um PDF e uma imagem sintéticos. Mostra OK ou o tipo do erro com a explicação do Google, o modelo que respondeu e uma conclusão por fluxo. Lê a chave do `.env.local` ou do `.env`, nunca a mostra. Gasta quatro chamadas da cota (mais uma por troca de modelo); os testes automáticos nunca o rodam |
| `npm run ai:measure` | Mede a leitura, à mão: lê quatro arquivos sintéticos com o provedor de `AI_PROVIDER` (uma chamada real por arquivo, com `gemini`) e compara com o gabarito. Mostra o modelo que respondeu, o tempo, uma linha "certo" ou "ERRADO" por conferência e os totais. `-- --only <caso>` roda um caso; `-- --regras` troca os arquivos pelos cinco textos de regra de média ("Propor regra com IA", cinco chamadas); `-- --planos-regra` lê sete planos inventados e confere a regra que vem com a leitura (sete chamadas); com `--antes`, os mesmos planos só pelo texto, como era antes (mais sete); `-- --save-files <pasta>` grava os arquivos para abrir. Os testes automáticos nunca o rodam |
| `npm run db:generate` | Depois de mudar `src/db/schema.ts`: gera a migração SQL em `src/db/migrations/` (commitar o arquivo gerado). Sem mudança, responde "No schema changes" |

- **CI** (`.github/workflows/ci.yml`): a cada push e pull request, o GitHub Actions roda duas tarefas ao mesmo tempo: lint, tipos e `npm test`; e o build com os testes no navegador. Sem segredos e só com a IA de demonstração: `ai:check` e `ai:measure` nunca entram ali. Falha no navegador guarda `test-results/` por 7 dias.
- **Telas do README** (`npm run docs:prints`, `scripts/docs-prints/`): mudou uma tela que aparece ali, rode de novo, **abra cada imagem** e commite junto.
  - Usa o mesmo começo dos testes no navegador (`tests/browser/app.ts`): pasta temporária, provedor de demonstração, nunca os dados nem a chave do autor. Nenhuma leitura é pedida, nem a de demonstração: o rascunho da revisão é escrito direto no banco.
  - **Dados inventados** em `term.ts`: cinco disciplinas, notas, faltas, regra salva e um plano para revisar. Nenhum nome de pessoa real.
  - **Dia fixo, 14/10/2026,** no servidor (`clock.cjs`) e no navegador: as imagens não mudam com a data em que são geradas.
  - Não é teste: fica fora do `test:browser` e do CI.
- Se o app disser que faltam migrações, rode `npm run db:migrate`.
- Para parar o servidor, `Ctrl+C` no terminal.
- Os roteiros à mão (o critério da etapa 1, a etapa 2 inteira, a revisão sem IA) e os detalhes do `ai:check` e do `ai:measure` estão em `docs/testes.md`. O `README.md` só apresenta o projeto e diz como rodar.
- Conferidos num clone limpo em 09/12/2026, com Node 22.23 e npm 10.9.

## 7. Telas

Navegação: menu lateral com o semestre atual, suas disciplinas e o calendário; o botão de envio fica no cabeçalho do semestre e da disciplina. Os desenhos mostram conteúdo e posição, não o visual final.

**O que já existe:** novo semestre (7.2, só com nome e datas), envio e revisão (7.3), disciplina (7.4), calendário (7.5) e notas com presença (7.6). **Ainda não existem:** "Hoje" (7.1; o item do menu fica desativado, com "em breve"), mapa mental (7.7), chat e prática (7.8) e história da matéria (7.9).

**Semestre atual:** por padrão, o semestre cujo período contém a data de hoje; se mais de um contiver (sobreposição é permitida), vale o de início mais recente; se nenhum contiver, o de início mais recente entre todos. O seletor do menu pode trocar.

### 7.1 Início ("Hoje")

```
+--------------+------------------------------------------------+
| 2026/2    v  |  Hoje, qua 09/12            [+ Enviar]         |
|              |                                                |
| Hoje         |  AULAS DE HOJE                                 |
| Calendário   |   08:00  Disciplina A     sala 12              |
|              |   14:00  Disciplina B     lab 3                |
| DISCIPLINAS  |                                                |
|  Disc. A     |  PRÓXIMAS AVALIAÇÕES                           |
|  Disc. B     |   em 3 dias  P3  Disc. A   peso 30%            |
|  Disc. C     |   em 9 dias  T2  Disc. B   peso 20%            |
|              |                                                |
| + Disciplina |  PARA REVISAR                                  |
|              |   Prog. dinâmica (errando) -> P3 Disc. A       |
+--------------+------------------------------------------------+
```

Lista também as aulas recentes sem material.

### 7.2 Novo semestre

```
Novo semestre
Nome [2027/1]   Início [__/__]   Fim [__/__]

[ Arraste o print do horário de aulas ]
[ Arraste o calendário acadêmico (opcional) ]
                                          [ Ler com IA ]
```

Hoje a tela tem só o nome e as datas. O print do horário é enviado depois, na página do semestre, e a leitura do calendário acadêmico não existe: feriados são cadastrados à mão, na tela Calendário (7.5), um a um ou pelo botão "Feriados nacionais" (passo 4 da etapa 2). Cursos anuais ou trimestrais usam o mesmo cadastro, com outro nome e outras datas.

- **Semestre sem disciplinas** (na página do semestre, desenho aprovado pelo autor): "Comece pelo seu horário" / "Envie o print e o app cria as disciplinas e as aulas.". O botão principal, "Enviar print do horário", abre o envio de sempre com "Ler horário" já escolhido (`UploadDialog` com `label` e `defaultFlow`); ao lado, "+ Criar disciplina à mão". Enquanto ele está na tela, o "Enviar arquivo" do cabeçalho fica neutro, para haver um botão amarelo só.
- **Aviso nas datas** (`TermDates`, `src/components/terms/term-dates.tsx`; regra em `termDatesNotice()`, `src/domain/term-dates.ts`), ao criar e ao editar: menos de 2 meses, mais de 8 (os dois dias das pontas contam) ou semestre já terminado. Acompanha a digitação e **não bloqueia**.
- **"Editar semestre"** (`TermEditor`, no cabeçalho do semestre): nome, início e fim. Se a mudança de datas tira aulas ou deixa avaliações ou feriados de fora, o mesmo diálogo diz quantos e pergunta antes de salvar (seção 8).
- **"Apagar semestre"** fica no canto desse diálogo, só enquanto não há disciplina nem arquivo.

### 7.3 Envio e revisão

```
+------------------------+-----------------------------------+
| plano_ensino.pdf       |  A IA entendeu:                   |
|                        |  Tipo        [Plano de ensino v]  |
|  [pré-visualização     |  Disciplina  [Disciplina A    v]  |
|   do arquivo]          |                                   |
|                        |  [x] P1  02/10  peso 30%   p.2    |
|                        |  [x] P2  06/11  peso 40%   p.2    |
|                        |  [!] T1  sem data          p.3    |
|                        |  [x] 14 tópicos           [ver]   |
|                        |        [Descartar] [Confirmar]    |
+------------------------+-----------------------------------+
```

- `[!]` é marcado pelo código, não pela IA: campo vazio, data fora do semestre, pesos que não somam 100%, página citada ausente e disciplina sem correspondência.
- **Data fora do semestre vinda da IA aparece marcada com `[!]` na revisão, nunca é descartada nem corrigida em silêncio, e bloqueia o Confirmar** (decidido com o autor): o estudante corrige a data, desmarca o item ou o descarta. Não há "Está certo assim" para ela. Se ele apagar a data no formulário, o item vira "sem data", que aceita "Está certo assim" e é gravado sem evento. O cadastro manual recusa a mesma data na hora (seção 13, passo 4), porque ali quem digitou pode corrigir na hora; na revisão, sumir com o item esconderia que a IA leu algo. Na etapa 2 a página aparece só como referência; conferir se ela existe fica para quando houver extração de texto (etapa 4 ou 6).
- A leitura do horário propõe disciplinas: liga às existentes por `name_key` e mostra as novas para o estudante confirmar.
- Horários propostos pela IA que conflitam (mesma regra do cadastro manual, seção 8) aparecem marcados na revisão, dizendo com qual horário conflitam. Nada é gravado enquanto o estudante não resolver.
- Arquivo repetido (mesmo hash) gera aviso.
- **"Está certo assim" só existe para três marcas do plano: sem data, sem peso e peso não reconhecido** (gravadas vazias; avaliação sem data fica sem evento). Todas as outras bloqueiam até o estudante corrigir, desmarcar ou descartar o item: data fora do semestre, data não reconhecida, peso inválido, tipo não informado e nome repetido; no horário, toda marca bloqueia.
- **Nome repetido dentro da mesma leitura é `[!]` que bloqueia** (dois "P1" no mesmo plano), sem "Está certo assim": o estudante renomeia, desmarca ou descarta. A comparação de nomes é sempre a da gravação manual (`nameKey()`: sem diferença de maiúscula, acento e espaços), na tela e de novo no servidor.
- **Avaliação que a disciplina já tem** (mesmo `nameKey()`): o plano **atualiza só o que o estudante confirma** (decidido com o autor). Um segundo plano não substitui nem cancela o anterior. Comparam-se data, peso e tipo, sempre contra o que o plano traz:
  - Campo que o plano não traz é ignorado: o que existe fica (por isso "sem data" e "sem peso" não são `[!]` nesses itens).
  - **Igual:** nada a fazer. Não pede nada, não conta e não é enviada.
  - **Preenche:** o plano só traz o que estava vazio. Sem `[!]`.
  - **Conflito:** algum campo tem outro valor. Bloqueia até o estudante escolher, para o item todo, "Manter" ou "Usar do plano"; nada vem escolhido. Com "Manter", o que estava vazio é preenchido do mesmo jeito.
  - O nome cadastrado nunca muda (é ele que liga os dois), a avaliação continua a mesma (mesmo ID), e nota, nota máxima, prova perdida, papel e chave da regra não são tocados. Peso que muda numa avaliação com nota avisa, sem bloquear: "O peso muda a sua média." ou, se a disciplina tem regra salva, "Este peso só vale se a regra da disciplina o usar. Confira a regra em Notas." (regra salva que esta versão não lê não conta, porque a média usa a padrão).
  - **Na tela** (protótipo aprovado pelo autor): etiqueta "Nova", "Já existe" ou "Já cadastrada, igual ao plano", neutra e com ícone; conflito sem escolha tem "Confira" em amarelo suave. Embaixo do resumo, uma caixa bege com uma linha por campo (valor da disciplina, seta, valor do plano; "igual" quando não muda; o tipo só quando difere; campo que o plano não traz não aparece). No conflito, dois botões lado a lado no estilo de opção (`choiceStyle()`): "Manter 22/02/2027" e "Usar 01/03/2027 do plano" ou, com mais de um campo diferente, "Manter o que está" e "Usar o do plano". Item igual fica em bege, com a caixa de inclusão desmarcada e inerte e "Nada a fazer.". Ao lado do contador: "4 avaliações no plano: 2 já existem, 1 igual e 1 nova."
  - **Há o que confirmar** quando existe ao menos um item a enviar **ou** um dado da disciplina a gravar: a carga horária (campo preenchido e válido, disciplina ainda sem carga), o nome do professor ou a presença mínima. Plano todo igual que traz a carga horária é confirmado só com ela, pelo botão "Confirmar carga horária" ("Confirmar dados da disciplina", se há professor ou presença mínima). Sem nada a gravar, o Confirmar fica bloqueado com o texto neutro "Nada para salvar: tudo já está cadastrado. Você pode descartar a leitura.", e o servidor recusa uma confirmação vazia ("Não há nada para salvar. Descarte a leitura.").
  - Trocar a disciplina do plano recalcula tudo e zera as escolhas; corrigir o item também pede a escolha de novo.
  - As outras marcas `[!]` (data fora do semestre, peso inválido, tipo não informado...) valem para o valor lido do plano e bloqueiam como nas avaliações novas, mesmo quando o resto é igual.
- **"Professor(a)" e "Presença mínima (%)"** (protótipo aprovado pelo autor; `CourseDataReview`, `src/components/readings/course-data-review.tsx`; regra em `src/domain/reading-course.ts`, pura): dois campos editáveis acima da carga horária, preenchidos pelo plano, cada um com o trecho original embaixo.
  - **A IA só copia.** O número sai do texto do limite de faltas, por `parseMinimumAttendanceText()`: "frequência mínima de 75%" é 75, e "mais de 25% de faltas" vira 75, com a conta à vista ("Conta do app: 100% − 25% de faltas."). Texto só em horas, com valores que não combinam ou que daria menos de 50%: campo vazio, com o trecho e um aviso, sem bloquear.
  - **Plano que não diz nada:** campo vazio. Campo vazio nunca apaga o que a disciplina tem.
  - **Disciplina com outro valor:** "Manter X" ou "Usar Y", nada marcado, e bloqueia até escolher. Digitar outro valor ou trocar a disciplina pergunta de novo. Nome igual por `nameKey()` ou a mesma porcentagem não pergunta nada.
  - A regra de média da mesma tela já usa a presença mínima que vai ser gravada.
- **"Como a média é calculada"** (protótipo aprovado pelo autor; `RuleReview`, `src/components/readings/rule-review.tsx`; regra em `src/domain/reading-rule.ts`, pura): abaixo das avaliações, a regra que veio na mesma leitura (seção 11).
  - **O que mostra:** a caixa "Usar esta regra"; uma linha por parte (nome, o que entra, peso); a substitutiva e a recuperação; escala e aprovação; "Confira isto", com as contradições do plano, a frase da IA e os "Confira" da proposta; o texto copiado, com a página; e o link "Ajustar a regra". Só aparece se o plano diz algo sobre a média.
  - **A caixa vem marcada** quando a regra está completa: nenhum campo obrigatório vazio, pesos somando 100% e avaliação em toda parte. Só ter algo em "Confira isto" não a desmarca. **Vem desmarcada** no resto e quando a disciplina já tem regra salva (mesmo uma que esta versão não lê), dizendo que marcar substitui a atual.
  - **Marcada:** a avaliação que a regra usa não precisa de peso próprio ("peso pela regra", sem `[!]`), e o aviso da soma dos pesos das avaliações some. Regra com campo vazio bloqueia o Confirmar até ajustar ou desmarcar; pesos que não somam 100% só avisam.
  - **Sem proposta** (fórmula que não cabe no modelo, ou regra que não veio em partes): o motivo e o texto, sem caixa. O estudante monta a regra em Notas.
  - **"Ajustar a regra"** abre o formulário do editor (seção 7.6) no lugar da revisão, com o arquivo ao lado, **sem confirmar antes**: ele trabalha sobre as avaliações da tela, ainda não gravadas, conhecidas pela chave do item ("a0"). A revisão fica escondida, não desmontada. "Usar esta regra" devolve a regra e marca a caixa; voltar com ajustes pergunta "Descartar os ajustes da regra?".
  - Item desmarcado sai da regra e volta quando é marcado de novo; nome corrigido não desfaz a ligação.
  - **O botão é um só:** "Confirmar N itens e a regra" ou, com a caixa desmarcada, "Confirmar N itens".
- **Sair sem salvar** (revisões do plano e do horário e editor da regra, `UnsavedGuard`, `src/components/forms/unsaved-guard.tsx`): com algo diferente de quando a tela abriu, inclusive o que está digitado numa correção aberta, sair pergunta "Sair sem salvar?" / "O que você mudou nesta tela será perdido.", com "Continuar aqui" (principal, com o foco) e "Sair sem salvar". Sem diferença, nada pergunta; confirmar, salvar e descartar também não. Nenhum rascunho fica no navegador.
  - **Links, abas e menu:** um ouvinte só na janela, então um link novo já está coberto. Tela que abre outra por código (`router.push`, como o envio com leitura) usa `leaveUnlessUnsaved()`.
  - **Voltar e Avançar:** `src/instrumentation-client.ts` registra o ouvinte antes do roteador do Next (o Chrome chama na ordem de registro), e o endereço volta para a tela. A distância no histórico vem da Navigation API; sem ela, vale um passo para trás. Um segundo "Voltar" antes de o endereço chegar também é desfeito: a tela pede a volta de novo até estar nela.
  - **Recarregar, fechar, digitar outro endereço** e voltar para uma página que não foi aberta pelo app: só existe o aviso do próprio navegador, com o texto dele.
- A pré-visualização embutida só entra depois de testar o PDF com `Content-Security-Policy: sandbox` dentro da página. Testado no passo 8 da etapa 2: funciona no Chrome e no Firefox.
- **Desenho escolhido (passo 8 da etapa 2): o arquivo ao lado da revisão.** No computador, o arquivo à esquerda (PDF em `<iframe>` com `title`, imagem em `<img>`) e os itens à direita. O "p.N" de cada item troca o endereço do quadro para `#page=N` (o leitor de PDF do navegador abre na página). O botão "Abrir arquivo" (nova aba) fica sempre visível, para quando o navegador baixa o PDF em vez de mostrar. No celular, só o botão, sem o quadro.
- O campo "Data da aula" e a classificação automática do envio são da etapa 4 (US08).

### 7.4 Disciplina

```
[AB] Disciplina A             [Editar disciplina] [+ Enviar arquivo]
     Prof. Fulano
[✓ Visão geral] [Notas] [Presença]
----------------------------------------------------------------
(conteúdo da aba)
```

- **Cabeçalho e barra de abas num layout só** (`src/app/terms/[termId]/courses/[courseId]/layout.tsx`): selo, nome, professor, "Editar disciplina" e "Enviar arquivo", e logo abaixo a barra (`CourseTabs`, `src/components/courses/course-tabs.tsx`).
- **"Editar disciplina"** (`CourseEditor`, `src/components/courses/course-editor.tsx`, sobre o `EditDialog` comum): nome e professor, com "Apagar disciplina" no canto do diálogo. Apagar abre uma segunda pergunta (`DeleteDialog`), que diz tudo o que sai, com a carga horária e a presença mínima quando preenchidas (`courseContents()` e `courseRemovalLines()`), e diz que os arquivos ficam no semestre. Depois, volta para o semestre.
- **Cada aba é uma rota:** "Visão geral" (`/terms/[termId]/courses/[courseId]`), "Notas" (`.../grades`, seção 7.6) e "Presença" (`.../attendance`, seção 7.6). Recarregar, voltar e abrir em nova aba do navegador funcionam. **Só aparecem abas que existem:** Mapa mental, Chat e prática e História entram na barra quando forem construídas. Uma página dentro de uma aba (o editor da regra, `.../grades/rule`) mantém a aba marcada, com `aria-current="true"`.
- **Visual:** o de um grupo de opções (`choiceStyle()`, seção 16); a aba atual em azul, com "certo" no lugar do ícone e `aria-current="page"`. No celular, a barra rola para o lado dentro dela, e a aba atual fica à vista.
- Disciplina de outro usuário, de outro semestre ou inexistente responde 404 nas três rotas: o layout confere, e cada página confere de novo, porque o Next não refaz o layout ao trocar de aba.
- No menu lateral, a disciplina continua marcada nas três abas.

**Visão geral** é um painel. Nada é calculado nela: os números e as frases são os mesmos das outras abas (`courseAttendance()`, `buildGradesView()`). De cima para baixo:

1. O aviso verde depois de confirmar uma leitura (`ConfirmedNotice`), quando houver.
2. **"Aula de hoje":** só as aulas desta disciplina na data de hoje, cada uma com dia, horário, horas, "Falta marcar" e os quatro botões da presença ("Faltei parte" abre o mesmo campo das horas). Sem aula: "Sem aula hoje." e a próxima (data e horário). Embaixo, "N aulas anteriores sem marca. Elas não contam como falta." e o link "Marcar na aba Presença"; as de hoje não entram nesse N, porque já estão ali.
3. **Dois cartões** lado a lado (empilhados no celular): a média no cartão azul de destaque (média, pontos, situação por extenso com ícone, a frase dos pesos que faltam ou o "quanto preciso", e "Ver notas") e **"Presença"** em branco (situação, barra, "Faltou X h de Y h permitidas." e "Ver presença"). Sem notas: "Ainda sem notas"; avaliações sem nenhum peso: "Ainda sem média"; sem carga horária ou presença mínima, a frase do que falta.
4. **"Próximas avaliações":** até 3, de hoje em diante, por data (`nextAssessments()`), com a etiqueta da disciplina, o dia da semana, a data e o peso. Nenhuma: "Nenhuma avaliação com data pela frente." e "Ver notas".
5. **Horário** (`#horario`) e **Materiais** (`#materiais`). O envio fica no cabeçalho, que está sempre logo acima.

### 7.5 Calendário

```
[Mês] [Semana]          < dezembro 2026 >      [+ Evento]
Seg     Ter     Qua      Qui      Sex      Sáb
 7       8       9        10       11       12
 aulaA   aulaB   aulaA    aulaC    aulaB    P3 Disc. A
Filtros: [x] aulas  [x] provas  [x] trabalhos  [x] feriados
```

Na etapa 2 (depois da revisão do passo 7), a tela segue o protótipo aprovado (`calendario-prototipo.html`, fora do repositório), sem FullCalendar e sem filtros:

- **Caixa "Feriados e dias sem aula"** no topo, separada das semanas, na cor "sem aula" (seção 16): título, "Adicionar feriado", "Feriados nacionais" e cada feriado como etiqueta (data e nome) com o lápis e a lixeira dos diálogos de sempre. Os feriados ficam aqui, e não na página do semestre, porque é onde se vê o efeito deles. A página do semestre mostra o andamento, as disciplinas e os arquivos do semestre.
- **Abas Semana e Mês** (duas opções: a ativa em azul com "certo", a outra branca com borda firme; seção 16), anterior, próximo e **Hoje**, e o título do período ("14/12 a 20/12" com "Esta semana"; "Dezembro de 2026"). Abre em Semana. **A visão e a data ficam na URL** (`?view=month&date=AAAA-MM-DD`; a semana é o padrão e não aparece), então recarregar e voltar funcionam; tudo são links, sem JavaScript no navegador. Sem data na URL, abre no dia de hoje (`localIsoDate()`, o relógio do computador, sem `Date` com fuso) ou, com hoje fora do semestre, no dia do semestre mais perto; "Hoje" vai sempre para hoje. Data inválida na URL é ignorada.
- **Semana** (tabela): colunas de segunda a sexta sempre, e sábado ou domingo só quando o dia tem aula, prova ou feriado; linhas com os pares início–fim distintos dos horários do semestre, em ordem (iguais de uma semana para outra). Cada aula é um bloco na cor da disciplina, com o selo, o nome (até duas linhas) e o local; duas aulas no mesmo horário dividem a célula. Coluna de feriado na cor "sem aula", com o nome no topo, e as aulas que existiriam ali riscadas, "sem aula" (`ghostLessons()`: `generateLessons()` sem feriados, só nas datas de feriado). Linha "Provas e trabalhos", quando a semana tem alguma, com o selo da disciplina, bandeira, nome da avaliação, nome da disciplina, tipo e peso. Coluna de hoje com borda azul e "hoje"; dias fora do semestre esmaecidos.
- **Mês** (grade de segunda a domingo): cada dia com os selos das aulas e a hora, o feriado na cor "sem aula" com o nome e as provas e trabalhos em etiqueta (abaixo); dias de outros meses e fora do semestre esmaecidos. Cada dia é um link para a semana dele.
- **Etiqueta de avaliação sempre leva a sigla da disciplina** (no mês, na semana e na lista do celular): o mesmo selo das aulas (`CourseBadge`) e depois o nome ("P1"), para duas "P1" de disciplinas diferentes não dependerem da cor. No mês é o `EventTag` (`src/components/calendar/event-tag.tsx`); a bandeira só aparece em telas largas, porque a sigla tem prioridade, e o nome que não cabe é cortado com reticências. O leitor de tela lê o nome completo ("Prova P1, Cálculo Diferencial", `eventLabel()`). Por isso o link do dia não tem `aria-label`, que calaria as etiquetas dentro dele.
- **Legenda** no rodapé: o selo e o nome de cada disciplina, e "Sem aula".
- **Celular (390 px):** a Semana vira a lista por dia do passo 5 (um cartão da semana mostrada); o Mês fica como grade compacta: aulas só com o selo, avaliações com a sigla e o nome (cortado, se não couber).
- **Sem horário cadastrado:** aviso compacto com o link para o semestre.
- A montagem é regra pura em `src/domain/calendar-views.ts` (`readCalendarQuery()`, `buildWeekView()`, `buildMonthView()`, `ghostLessons()`), com testes; os links, em `src/lib/calendar-href.ts`.

### 7.6 Notas

```
Componente      Peso   Nota     Data
P1              30%    [6,0]    02/10
P2              40%    [7,5]    06/11
Trabalhos       30%             (média de T1, T2, T3)
  T1                   [8,0]
  T2                   [ -- ]
Regras: substitutiva troca a menor prova; aprovação >= 6,0

Média parcial: 6,9     Para passar, em T2 e T3: média >= X
[Editar regra]  [Simular nota]
```

Na etapa 3 (passo 5), a tela segue o protótipo aprovado e fica em `/terms/[termId]/courses/[courseId]/grades`, a aba "Notas" da disciplina (seção 7.4):

- **Cartão azul:** "Média parcial (só o que já tem nota)" com 1 casa e "Já vale X pontos de 10 · faltam A e B" (o "de 10" é a soma dos pesos × a escala: pesos que somam 60% dão "de 6"). Com tudo lançado e os pesos completos (seção 9), "Média final". Quando 1 casa faria a média parecer do outro lado da aprovação (5,96 viraria "6,0"), mostra 2 casas.
- **Cartão "Situação":** etiqueta com ícone e rótulo por extenso, o motivo (`gradeExplanation()`), a frase do "quanto preciso" (neutra) e "Ver conta", um `<details>` com a fórmula e os números usados. Nada diz quem fez a conta.
- **Avaliações** (Componente, Peso, Nota, Data): **é aqui que elas são cadastradas, editadas e apagadas.** Ao lado do título, "Adicionar avaliação"; embaixo dele, "Os pesos somam X%." (com regra salva, os pesos dos componentes dela; na regra padrão, os das avaliações); no fim de cada linha, o lápis e a lixeira (no celular, no canto do cartão), com o nome da avaliação no nome acessível ("Editar P1", "Remover P1") e os diálogos e as ações de sempre (`AssessmentDialog`, `DeleteButton`). "Remover avaliação?" diz também o que mais se perde: em destaque, "A nota 5,0 também será apagada." (inclusive a guardada de uma prova perdida) e, se ela está ligada à regra salva (`inSavedRule()`), "A regra ficará sem esta parte."; o botão é o terracota. Mudar a data ou o peso refaz a média e o "quanto preciso" na hora, e a nota digitada fica. Selo "mín. 4,0", grupo com a nota parcial e os itens recuados. O que a regra não pesa continua à vista, com o motivo ("Fora da média: falta o peso."), e parte da regra sem avaliação cadastrada também. A nota é um campo na linha, salva ao sair ou com Enter, só se mudou; erro ao lado do campo. "Marcar prova perdida" aparece só em prova normal; marcada, o campo dá lugar à etiqueta e a "Desfazer".
- **Embaixo:** o aviso da regra padrão (ou "Regra salva", quando há uma), com o botão "Editar regra"; o aviso de regra salva que não pôde ser lida; e "Regras lidas do plano (p. N): …" como texto, com o link para a página; acima de 240 caracteres, fica recolhido.
- **Editor da regra** (`.../grades/rule`, protótipo aprovado pelo autor; componentes em `src/components/grades/rule-editor/`, regra em `rule-editor.ts`, seção 9). Tudo fica na tela até "Salvar regra", que volta para Notas; "Cancelar" e "Voltar para Notas" não salvam nada. Cartões, de cima para baixo:
  - **"O que o plano diz"** (bege, só se houver texto copiado): o texto, sempre como texto, e a etiqueta "p. N".
  - **"Propor regra com IA"** (protótipo aprovado pelo autor), nesse mesmo cartão, que só existe com o texto copiado: botão azul-claro e, ao lado, "Envia este texto e os nomes e tipos das avaliações ao Google (não o arquivo nem as notas). Gasta 1 das 20 chamadas gratuitas do dia. Nada é salvo sem você.". Durante a chamada, só o botão para ("Propondo…"). Erro em terracota ao lado do botão, que continua ativo.
    - A proposta **preenche o editor**, sem salvar. No topo, com o foco, o aviso amarelo suave "Proposta da IA. Nada foi salvo. …", a frase da IA depois de "A IA disse:" (texto puro) e "Voltar ao que estava antes", que devolve a tela de antes da proposta.
    - **"Confira":** cada campo em que o código não teve certeza fica amarelo suave, com a etiqueta "Confira" ao lado do título e o motivo por escrito. Some quando o estudante muda o campo ou liga uma avaliação.
    - **Pergunta antes de trocar** ("Trocar o que está na tela pela proposta da IA?"): quando há regra salva ou algo mudado na tela, antes da chamada, para cancelar não gastar a cota; e quando o estudante digitou durante a chamada, com a resposta já em mãos.
  - **"Geral":** nota máxima e média para aprovar; a presença mínima é só citada, porque fica na aba Presença.
  - **"Componentes da média":** "Pesos somam N%" (diferente de 100% avisa, não bloqueia) e, por componente, nome, peso, nota mínima ("sem mínimo" até tocar) e as avaliações ligadas em etiquetas, com "x" e "Ligar avaliação". Com duas ou mais: "Média simples" ou "Média ponderada" (um peso por item) e "Descartar a menor nota" (quantas). Embaixo, "Avaliações fora da regra: …".
  - **"Prova substitutiva" e "Recuperação":** desligadas por padrão; o interruptor abre os campos. Modo e componentes da substitutiva não vêm escolhidos. A faixa 3,0 a 5,99 (as médias são comparadas com 2 casas) e a média 6,0 da recuperação são só sugestão. Não há campo de porcentagem de presença: "Exige a presença mínima da disciplina" copia a da disciplina, e a tela avisa quando ela mudou depois de salvar.
  - **"Salvar regra" com "Confira" na tela** pergunta antes, só quando nada mais impede de salvar: "Salvar com N campos por conferir?" (os que estão à vista; um cartão desligado não conta) e, se alguma avaliação ficou sem ligação, "\"Trabalho em grupo\" (peso 40%) vai ficar fora da média.". "Voltar e conferir" é o botão principal, com o foco, e leva ao primeiro campo marcado; "Salvar mesmo assim" salva. Peça comum: `StayDialog` (`src/components/forms/stay-dialog.tsx`).
  - **Sair com algo mudado** (inclusive uma proposta aplicada) pergunta "Sair sem salvar?", como nas revisões da leitura (seção 7.3).
  - **Erros** ao lado do campo na primeira tentativa de salvar (o foco vai para o primeiro) e somem conforme são corrigidos; o que o servidor recusa aparece no topo ou no campo, e nada do que foi digitado se perde.
- **O peso da avaliação e o peso na regra podem ser diferentes.** Com regra salva, só o do componente conta na média. O da avaliação (`assessments.weight`) continua guardado e aparece no calendário, na Visão geral, na revisão do plano e nas linhas "fora da média"; o editor não o altera.
- **"Simular nota"** (protótipo aprovado pelo autor; `GradeSimulation`, `src/components/grades/grade-simulation.tsx`; regra na seção 9): o estudante testa as notas que ainda não tem. **Nada é salvo:** nenhuma ação de servidor, nada no navegador; sair ou recarregar descarta tudo.
  - **Botão** no cartão "Situação", só quando há regra e alguma nota a simular. Uma disciplina com tudo lançado ainda o mostra se a regra prevê substitutiva ou recuperação sem nota.
  - **Durante a simulação,** um cartão só, de borda tracejada azul, toma o lugar dos dois do topo: etiqueta "Simulação: nada é salvo", "Sair da simulação", a média, os pontos, os motivos, o "quanto preciso" e "Ver conta", refeitos a cada tecla. Faltando nota ou peso: "Média parcial nesta simulação", sem dizer se passa. Com a média fechada: "Média final nesta simulação" e "Você passaria", "Você não passaria", "Você ficaria em risco: ainda haveria recurso" ou "Você reprovaria por falta".
  - **Lista:** linha simulada com fundo azul-claro, "simulada" ao lado do nome e campo de borda azul; "não cadastrada" no que a regra prevê e não tem avaliação. As notas reais viram texto, e somem adicionar, editar, remover, "Marcar prova perdida" e "Editar regra".
  - **Foco:** vai para o primeiro campo ao entrar e volta para o botão ao sair. O resultado é `aria-live="polite"`.
  - A lista real fica escondida, não desmontada, para uma nota ainda sendo salva não perder a mensagem de erro.
- Sem avaliações, só o estado vazio compacto, com o botão "Adicionar avaliação", que abre o diálogo ali mesmo.
- **Abaixo de 1024 px,** a mesma tabela vira um cartão por componente, com os itens do grupo dentro dele.
- **Presença** (passo 6): cartão próprio, na aba "Presença" (`/terms/[termId]/courses/[courseId]/attendance`); até as abas existirem, ficava no fim desta tela.
  - **Topo:** a situação por extenso com ícone (`ATTENDANCE_LABELS`), a barra de horas faltadas sobre as permitidas (decorativa: a frase diz o mesmo), "Você faltou 4 h de 15 h permitidas. Ainda pode faltar 11 h (cerca de 2 aulas de 4 h)." e "Ver conta". Sem carga horária ou presença mínima, no lugar disso, a frase do que falta e o formulário abaixo, já aberto; as aulas continuam podendo ser marcadas.
  - **"Editar"** abre "Carga horária (horas)" e "Presença mínima (%)" no próprio cartão, com o erro ao lado do campo. A presença é digitada em porcentagem (75) e gravada em fração (0,75). Apagar um valor volta ao estado sem dados.
  - **Aulas,** da mais recente para a mais antiga: data, dia, horário, horas e os botões "Fui", "Faltei", "Faltei parte" e "Não teve aula", salvos no clique; clicar no selecionado (`aria-pressed`) limpa. "Faltei parte" abre na linha o campo das horas. O nome acessível é o texto do botão e a aula ("Faltei, 12/11, quinta"), com a hora quando o dia tem duas. Sem marca: "Falta marcar", só até hoje, em etiqueta neutra: não é erro.
  - **"Marcar as N como Fui"** (`MarkAllAttended`; `markLessonsAttendedAction`, desenho aprovado pelo autor), acima da lista: "N aulas sem marca" / "Falta marcar · depois você corrige as exceções". Marca as aulas **antes de hoje** e sem marca; a de hoje fica de fora, porque pode ainda não ter acontecido. Nunca troca uma marca, e "Não teve aula" é uma delas; feriado não tem aula para marcar. O navegador manda as aulas que mostrou, e o servidor confere cada condição de novo na mesma transação. Depois, o lugar do botão diz quantas foram marcadas, com o foco.
  - **"Editar horas"** corrige a duração, com a do horário como dica; campo vazio, ou "Voltar para N h", volta a ela.
  - **"Próximas aulas (N)"** fica recolhida e não tem botões de marca (dá para editar as horas).

### 7.7 Mapa mental

```
                 +-- Divisão e conquista (dominado)
  Disciplina A --+-- Algoritmos gulosos  (visto)
                 +-- Prog. dinâmica      (errando)  <- selecionado
                        +-- Mochila
                        +-- Alinhamento
                                   | PAINEL LATERAL            |
                                   | Conceito (resumo)         |
                                   | Materiais: aula12.pdf p.4 |
                                   | Dúvidas: 2                |
                                   | [Perguntar] [Praticar]    |
```

Cor por status. O usuário pode mover, renomear, criar e apagar nós. As posições ficam salvas.

### 7.8 Chat e prática

```
Chat - Disciplina A                  [conversas anteriores v]
você: por que a mochila lê a linha anterior?
IA:   ... [fonte: aula12.pdf, p.4]       [salvar como dúvida]
--------------------------------------------------------------
[Resolver lista] -> escolhe o arquivo -> explicação + gabarito
[Praticar]       -> responde antes de ver a resposta
```

O gabarito gerado aparece como "não oficial", com os itens duvidosos marcados.

### 7.9 História da matéria

```
Disciplina A > História

02/12  Aula 11 - Algoritmos gulosos
       Fechou o assunto: quando a escolha local basta.
       [aula11.pdf]

04/12  Aula 12 - Programação dinâmica      (enviado em 07/12)
       Por que veio agora: casos em que o guloso falha.
       [aula12.pdf] [foto_quadro.jpg]

09/12  Aula 13 - sem material               [+ Enviar]
```

Um envio atrasado entra no lugar certo e atualiza o trecho seguinte da história.

## 8. Modelo de dados

Todo dado pertence a um usuário, desde a etapa 1. Enquanto não há login, existe um único usuário, criado na primeira execução. A função `getCurrentUser()` é o único lugar do código que sabe quem é o usuário; na etapa 10 ela passa a ler a sessão de login.

| Entidade | Campos principais |
| --- | --- |
| Usuário | nome, e-mail (opcional até a etapa 10), preferências de explicação (um só, fixo, na primeira versão), quando aceitou o aviso de privacidade da IA |
| Semestre | usuário, nome, início, fim |
| Disciplina | semestre, nome, professor (opcional), carga horária em horas de relógio, presença mínima (fração de 0 a 1), regra de média em JSON (as três opcionais; as faltas saem das aulas, seção 9) |
| Horário | disciplina, dia da semana, hora inicial e final, local, válido de, válido até (vazio = até o fim do semestre) |
| Aula | disciplina, data, marca de presença (fui, faltei, faltei parte, não teve aula; vazia = não marcada), horas de falta e horas corrigidas da aula (vazias = a duração do horário); na etapa 4, título e resumo na história |
| Evento | semestre, disciplina (opcional, vazia em feriados), tipo (prova, trabalho, feriado, outro), data, material de origem e página |
| Avaliação | disciplina, nome, tipo (prova ou trabalho), papel (`role`: normal, substitutiva ou complementar), chave na regra de média (`rule_key`), peso, nota máxima, nota obtida, prova perdida (sim ou não), evento |
| Material | semestre, disciplina (opcional), aula (opcional), nome original, tipo, tamanho, hash, data de envio |
| Página | material, número, texto extraído (base da busca) |
| Tópico | disciplina, tópico pai, nome, resumo, status, posição no mapa |
| Tópico–Material | tópico, material, página |
| Avaliação–Tópico | avaliação, tópico |
| Conversa e Mensagem | disciplina, autor, texto, fontes citadas |
| Dúvida | tópico, texto, resposta, resolvida |
| Tentativa | tópico, questão, resposta, acertou, data |
| Flashcard | tópico, frente, verso, próxima revisão, intervalo |
| Tarefa | disciplina, título, prazo, feita, lembrete |
| Tarefa da IA | material, fluxo (horário ou plano), estado, tentativas, próxima tentativa, rascunho (JSON com a resposta da IA e a versão normalizada), tipo do erro e mensagem curta |

- Material pertence ao semestre e, quando for o caso, a uma disciplina. O print do horário e o calendário acadêmico são do semestre, sem disciplina.
- Arquivo com hash igual a outro do mesmo usuário gera aviso; o usuário decide se envia mesmo assim.
- **Apagar um arquivo** (`deleteMaterialRow()`, `src/db/material-edits.ts`; `deleteMaterial()`, `src/services/delete-material.ts`) leva as leituras dele, e com elas o rascunho e a regra copiada do plano. Avaliações, eventos e horários lidos dele ficam, sem arquivo nem página de origem.
  - Recusado enquanto a IA o lê (leitura "rodando"). Leitura na fila ou para revisar sai junto.
  - **Ordem:** primeiro o banco, numa transação; depois o arquivo no disco. Se o disco recusar, a resposta diz qual arquivo sobrou. O nome no disco é o ID do material, então nenhum outro o usa, nem um envio repetido do mesmo conteúdo.
- **Apagar uma disciplina** (`deleteCourse()`, `src/db/course-edits.ts`) leva, numa transação, as avaliações com as notas, os eventos delas, as aulas com as marcas, os horários, a regra, a carga horária e a presença mínima. Os arquivos **não** são apagados: viram arquivos do semestre, com as leituras deles.
  - Uma leitura para revisar pode citar a disciplina apagada. `withoutMissingCourses()` (`src/domain/reading-review.ts`), usada na tela e no Confirmar, deixa o plano sem disciplina e propõe de novo, como nova, a do horário.
- **Mover um arquivo** só troca a disciplina dele, no mesmo semestre, ou o deixa no semestre. O que já foi lido dele continua na disciplina onde foi confirmado. Se a IA estiver lendo o plano, o rascunho sai com a disciplina nova.
- **Apagar um semestre** (`deleteTerm()`, `src/db/term-edits.ts`): só sem disciplinas e sem arquivos, conferido de novo no servidor. Os feriados dele saem junto.
- **Mudar as datas de um semestre** (`updateTerm()`, `src/db/term-edits.ts`) recalcula as aulas na mesma transação; as que continuam mantêm o ID e as marcas.
  - **Pergunta antes,** sem gravar nada, quando alguma aula deixa de existir ou quando avaliação com data ou feriado passa a ficar fora do semestre. Com marca de presença ou horas corrigidas a perder, é a pergunta de sempre (seção 9); sem nada disso, é neutra: "Mudar as datas do semestre?" e "Salvar mesmo assim" (`question`, em `FormState`).
  - Avaliações, eventos e feriados que ficam de fora **não** são apagados.
  - Recusado se as datas novas fizerem dois horários de uma disciplina se cruzarem. Só acontece com um horário que estava fora do semestre.
- **Remover horário, disciplina e semestre será sempre por funções em transação** (em `src/db/`), nunca por `DELETE` solto: elas apagam antes as aulas dependentes, que são geradas e não valem sozinhas, e soltam ou recusam com erro claro o que não pode sumir junto (as chaves `RESTRICT` são a última barreira, não a mensagem). `deleteScheduleSlot()` fica em `src/db/calendar.ts`; a checagem de material ligado à aula entra na etapa 4, com a ligação. Remover feriado e avaliação também é por função em transação: o feriado recalcula as aulas, e a avaliação leva junto o evento dela.
- Nome de disciplina é único dentro do semestre. O fim do semestre vem depois do início. Semestres podem se sobrepor (ver "Semestre atual", seção 7).
- O usuário único é criado na primeira execução com nome padrão e e-mail vazio. O e-mail passa a ser obrigatório no login, na etapa 10.
- As aulas são geradas a partir do Horário, entre o início e o fim do semestre, pulando feriados. Um horário novo vale a partir de uma data: aulas passadas não mudam, as futuras são recalculadas.
- Regra em `generateLessons()` (`src/domain/generate-lessons.ts`): o dia da semana segue a ISO 8601 (1 = segunda, 7 = domingo); a validade inclui os dois dias das pontas, vazia vale o semestre inteiro e o que passar do semestre é cortado. **Trocar o horário a partir de uma data** são dois horários: o antigo válido até a véspera e o novo a partir da data, por isso o dia da troca tem só a aula nova. Quem faz isso é `replaceSlotFrom()` (`src/db/calendar.ts`), numa transação só: as aulas até a véspera mantêm o ID (detalhes no passo 12 da seção 13). Duas faixas da mesma disciplina no mesmo dia geram duas aulas. Cada aula sai com o horário de origem (`slotId`) e a data, o par que a identifica.
- **Horários que conflitam são recusados no cadastro:** dois horários da mesma disciplina, no mesmo dia da semana, com horas que se cruzam e validades que se cruzam (validade vazia conta como o semestre inteiro). A mensagem diz qual horário conflita (dia, horas e validade). Horas que só se encostam (08:00–10:00 e 10:00–12:00) não conflitam. A mesma regra vale para os horários propostos pela IA: o conflito aparece na tela de revisão para o estudante resolver e não é gravado direto. `generateLessons()` não corrige duplicatas: confia que o cadastro já recusou o conflito.
- O material guarda só o estado do arquivo. O estado da leitura da IA fica na Tarefa da IA; "descartado" vale para a leitura, nunca para o arquivo.
- Do plano de ensino, a etapa 2 salva só provas e trabalhos (Evento com data, Avaliação com nome e peso). A regra de média e o limite de faltas ficam no rascunho da tarefa como **texto copiado do plano, com a página** (até 1.500 caracteres cada; mais que isso é cortado com `[!]`). **Desvio assumido:** a etapa 3 transforma esse texto na regra estruturada (seção 9) com uma chamada só de texto, sem reenviar o arquivo; e a etapa 4 lê o plano de novo para os tópicos. Pedir tudo agora deixaria a resposta maior, e um JSON cortado derrubaria a leitura inteira por dados que nenhuma tela da etapa 2 usa.
- Status do tópico: não visto, visto, errando, dominado. "Errando" e "dominado" só mudam por Tentativas ou edição manual. Sugestão inicial: dominado = 3 acertos seguidos; errando = 2 erros nas últimas 3.

## 9. Regra de média

A IA preenche um formulário e o resultado é salvo como dados validados (`gradingRuleSchema`, versão 1, `src/domain/grading/rule.ts`; coluna `courses.grading_rule`). Os números abaixo são só exemplo.

```json
{
  "version": 1,
  "scale": 10,
  "passingGrade": 6.0,
  "components": [
    {"id": "P1", "name": "P1", "weight": 0.3},
    {"id": "P2", "name": "P2", "weight": 0.3, "minimumGrade": 4.0},
    {"id": "project", "name": "Projeto", "weight": 0.3, "aggregation": "weighted",
     "items": [{"id": "S1", "weight": 0.4}, {"id": "S2", "weight": 0.6}]},
    {"id": "aps", "name": "APs", "weight": 0.1, "aggregation": "average", "dropLowest": 1,
     "items": [{"id": "AP1"}, {"id": "AP2"}, {"id": "AP3"}]}
  ],
  "substituteExam": {"mode": "replaces_missed", "componentIds": ["P1", "P2"],
                     "requiresDocument": true, "onlyIfHigher": true},
  "complementary": {"ifAverageBetween": [5.0, 6.0], "minimumAttendance": 0.75,
                    "onPass": {"setAverageTo": 6.0}, "onFail": "keep"},
  "customFormula": null
}
```

- **As regras são configuráveis, não fixas** (decidido com o autor, a partir de um plano real). Cada parte é uma opção, e uma disciplina pode usar outra combinação. Campo desconhecido é recusado, não ignorado.
- **Componentes e itens:** componente sem itens recebe a nota (P1); componente com itens (projeto, APs) é calculado por eles, e só ele pesa na média final. `average` é a média simples dos itens; `weighted` usa o peso de cada um. `dropLowest` tira as menores notas do grupo, sempre deixando uma. Os IDs não se repetem na regra inteira.
- **`customFormula`** é para regras que o formulário não expressa e, por enquanto, só aceita `null`. Quando existir, será avaliada por um parser restrito, **nunca com `eval`**.
- **Regra padrão** (`defaultGradingRule()`, `src/domain/grading/default-rule.ts`): sem regra salva, cada avaliação com peso vira um componente, na escala 10, aprovação com 6,0, sem mínimo nem substitutiva. É montada em memória, **nunca gravada**, e vai com `isDefaultRule: true` para a tela avisar. Avaliação sem peso fica fora da média (o app não inventa peso); se nenhuma tem peso, não há regra.
- **Editor da regra** (`src/domain/grading/rule-editor.ts`, puro): o estado do formulário guarda os campos como digitados, e as funções vão da regra ao estado (`initialEditorState()`) e do estado à regra (`editorToRule()`), com os erros por campo ou `{ rule, links }`.
  - **A regra só conhece os IDs das folhas** (componente sem itens, ou item). Quem liga folha e avaliação é a `rule_key` da avaliação, nunca o nome. A substitutiva e a recuperação (`complementary`) não têm folha: são achadas pelo `role`, com a `rule_key` vazia.
  - **O ID de um componente ou item nunca muda enquanto ele existe.** Os novos são UUID; os que vieram da regra padrão ficam com o ID da avaliação. Com 0 ou 1 avaliação ligada, a folha é o próprio componente. Ao ligar a segunda, ele ganha itens com IDs novos; ao voltar para uma, perde os itens. A escolha da substitutiva acompanha essas trocas.
  - **Item cuja avaliação foi apagada** continua no estado, sem avaliação: abrir e salvar não perde nada da regra.
  - **Cada avaliação entra uma vez só:** num componente, como substitutiva ou como recuperação; as duas últimas precisam ser provas. `linkProblems()` confere isso na tela e de novo no servidor.
  - **Salvar** (`saveGradingRuleWithLinksAction()`, gravação em `saveGradingRuleWithLinks()`, `src/db/grades.ts`): a regra, a `rule_key` e o `role` de cada avaliação numa transação só, depois de conferir o dono, as ligações e a presença exigida, que precisa ser a `minimum_attendance` da disciplina naquele momento. Primeiro todas as avaliações da disciplina voltam a normais sem ligação, depois entram as escolhidas: duas podem trocar de lugar sem esbarrar no índice único. Nota, nota máxima, peso e prova perdida não são tocados.
  - O nome de um item é o da avaliação ligada (`findCourseGrades()` usa o atual); o nome do componente é o que o estudante escreveu.
  - `onlyIfHigher` é sempre gravado `true`, porque o editor não oferece a outra opção. Se a regra salva tem `false`, o cartão da substitutiva avisa antes que salvar muda isso.
- **Proposta da IA** (`proposalToEditor()`, `src/domain/grading/rule-proposal.ts`, pura): transforma a regra transcrita (seção 11) no estado do editor, com `flags`: a chave do campo (as mesmas dos erros do editor, mais `substitute.document`) e a frase curta que a tela mostra com "Confira". Nada é gravado, e nenhuma nota ou ligação das provas de substitutiva e recuperação muda.
  - **Valores:** só entra o que o código sabe ler (`parseWeightText()`, `parseScaleText()`, `parseGradeValueText()` e `parseDropText()`, em `transcribed-values.ts`). Peso, faixa e média da recuperação que não dá para ler ficam vazios; escala e aprovação ficam com o valor que estava na tela. Sempre com "Confira" e, quando há, o texto do plano entre aspas. Parte sem nota mínima no plano fica sem mínimo, sem "Confira".
  - **Pesos que só fazem sentido juntos** (`parseRelativeWeights()`): "2" e "3", ou "30 pontos" e "70 pontos", viram a parte de cada um na soma, com "Confira" dizendo a conta. Só quando todos estão escritos do mesmo jeito. Com pontos e sem escala no plano, a nota máxima é a soma deles.
  - **Substitutiva e recuperação** são achadas pelo nome que a IA deu (`assessmentName`), antes dos componentes, e nunca entram neles.
  - **Ligação só por nome idêntico** (`nameKey()`), e cada avaliação uma vez. "Lista 1" e "Lista 2" para o componente "Listas" são só citadas no "Confira" (mesmo começo, também no singular). Plano que divide um trabalho em partes, com uma avaliação só para o trabalho todo: liga o trabalho e avisa que entra uma nota só.
  - **Substitutiva e recuperação** aparecem só se o texto as cita. O que ele não diz (modo, documento, faixa, presença) não vem escolhido. A presença só é exigida se a disciplina tem presença mínima.
  - `remainingFlags()` tira o "Confira" do campo que mudou.
  - **A medição (`--regras`) passa por esta mesma função,** sem avaliações: mede o que a IA leu, não a ligação, que é do código.
- **Substitutiva:** `replaces_missed` só entra no lugar de uma prova marcada como perdida (uma prova só: a primeira perdida na ordem da regra; as outras contam zero); `replaces_lowest` entra no lugar da menor nota; `replaces_missed_or_lowest` entra no lugar da prova perdida, se houver uma entre os componentes citados, e senão no lugar da menor nota (decidido com o autor). **Vale a maior das duas** (`onlyIfHigher`, padrão `true`, decidido com o autor); com `false`, a substitutiva entra mesmo sendo menor. Prova perdida sem substitutiva que a cubra conta zero; com ela, fica pendente.
- **Complementar** (nas telas, sempre "Recuperação"; `complementary` é só o nome no código e no banco): só com todas as notas lançadas, a média dentro da faixa (as duas pontas incluídas) e a frequência atendida. Nota igual ou maior que a de aprovação leva a média a `setAverageTo`; abaixo disso, a média continua a de antes.
- **`computeGrades()`** devolve a média parcial (só do que já tem nota, e a tela diz isso), os pontos acumulados (soma de peso × nota), quanto do peso já tem nota, a média final (só com todas as notas e os pesos fechados, abaixo), a situação, os motivos e os mínimos pendentes. Pesos que passam de 100% não quebram: a média segue a proporção, com um aviso nos motivos.
- **A média só fecha com os pesos completos (decidido com o autor),** na regra padrão e na salva: os pesos em uso (com regra salva, os dos componentes) somam pelo menos 100%, com tolerância de 0,1 ponto (três de 33,3% dão 99,9%), e, na regra padrão, nenhuma avaliação comum está sem peso. Antes disso não há "Aprovado" nem nenhum "Reprovado por nota": a média é "parcial", a situação é "Em andamento" e `openWeights` traz a frase ("Os pesos cadastrados somam 30%. Faltam 70% para fechar a média." e "P2 está sem peso."), mostrada em Notas, na Visão geral e na simulação. "Reprovado por falta" não depende dos pesos. Os pesos dos itens **dentro** de um componente continuam só com aviso.
- **Nota mínima (decidido com o autor): a média é sempre calculada normalmente; só a situação muda.** Componente com mínimo e ainda sem nota: em andamento, com o mínimo em `pendingMinimums` ("na P2 você precisa de pelo menos 4,0"). Nota abaixo do mínimo que a substitutiva ou a complementar ainda pode corrigir: `at_risk`. Sem recurso: `failed_minimum`. Uma complementar aprovada também resolve o mínimo.
- **Situações:** `in_progress`, `at_risk` (reprovaria agora, mas ainda há recurso), `passed`, `failed` (pela média), `failed_minimum` e `failed_attendance`. "Ainda há recurso" é conferido com as melhores notas possíveis no que falta.
- **Rótulos** (`src/domain/grading/status-labels.ts`, decididos com o autor), sempre por extenso, nunca só cor: "Em andamento", "Em risco", "Aprovado", "Reprovado por nota", "Reprovado por nota mínima", "Reprovado por falta"; na presença, "Dentro do limite", "No limite", "Estourou o limite". `gradeExplanation()` junta os motivos e os mínimos pendentes em frases completas ("Na P2 você precisa de pelo menos 4,0.").
- **Arredondamento:** 2 casas antes de comparar com qualquer limite, para 5,999999 não reprovar. Efeito: 5,995 vira 6,0 e aprova.
- **Frequência:** `computeGrades()` recebe `{ attended, minimum }`: a fração da carga, contando que o estudante não falte mais, e a presença mínima. **A presença mínima tem uma fonte só, `courses.minimum_attendance`** (decidido com o autor); a regra não tem esse campo na raiz e o recusa. `complementary.minimumAttendance` continua na regra, porque é outra condição. Com mínimo e sem frequência conhecida, a situação considera só as notas e um motivo avisa.
- **"Quanto preciso" não aparece com os pesos em aberto:** sem saber quanto valem as avaliações que faltam, qualquer número seria chute, e a frase dos pesos já diz o que falta.
- **"Quanto preciso"** (`neededGrade()`): testa a mesma nota em todas as pendentes, de 0 até a máxima, em passos de 0,1, e devolve a menor que aprova (0 se já passou), ou diz que não é possível. Usa a mesma `computeGrades()`, então nunca responde abaixo do mínimo do componente. Não conta com a complementar, e avaliação sem nota que não está entre as pendentes vale zero.
- **"Simular nota"** (`src/domain/grading/simulation.ts`, pura, roda no navegador): não calcula nada, só prepara a entrada do `buildGradesView()`, e nada é gravado.
  - **`startSimulation()`** diz o que ganha campo: avaliação que entra na regra, sem nota e não marcada como perdida; parte da regra sem avaliação; e a substitutiva e a recuperação previstas na regra, enquanto não têm nota. O que não está cadastrado entra como avaliação provisória, só em memória (`registered: false`). Regra padrão não tem substitutiva nem recuperação.
  - **`applySimulation()`** devolve cópias com as notas digitadas e a mensagem de cada campo inválido, que fica sem nota. Nota real nunca muda. "7," no meio da digitação vale 7, para "7,5" não passar por um erro; o resto segue `parseGradeText()`.
  - **`simulationVerdict()`** só responde com a média final fechada (`complete` do resumo, isto é, sem nada em `pendingIds` e com os pesos completos; "Você reprovaria por falta" só pede todas as notas): a substitutiva de uma prova perdida é obrigatória; a recuperação, não.
  - A frase "A recuperação não entra nesta conta." do "quanto preciso" some quando a recuperação já tem nota (na simulação, digitada).
- Testes obrigatórios: substitutiva (os três modos), descarte, nota mínima, complementar, pesos aninhados, pesos que não somam 1 e disciplina sem nenhuma nota.

### Exemplo real: plano de ES1 (sem dados pessoais)

O que a regra de média precisa expressar (coberto pelo formato acima e por teste em `tests/domain/grading/`, com pesos de exemplo):

- **Substitutiva só para quem perdeu uma prova, com documento.** Ela entra no lugar da prova perdida, não da menor nota (`replaces_missed`; `replaces_lowest` é o outro modo).
- **Aprovação:** média final ≥ 6 **e** frequência ≥ 75%.
- **Avaliação complementar:** média entre 5 e 6, com frequência ≥ 75%. Nota ≥ 6 na complementar leva a média final a **6** (não faz média com ela). **Nota abaixo de 6 na complementar: a média final continua a de antes** (não diminui; decidido com o autor).
- **Descarte:** a menor nota das APs sai.
- **Pesos aninhados:** as notas das sprints pesam dentro do projeto, e só a nota do projeto pesa na média final. Por isso um grupo aceita pesos próprios dos itens (`weighted`), não só a média simples.

### Presença (decidido com o autor, etapa 3)

As faltas são contadas **por aula marcada**, sobre as aulas geradas pelo horário, e **por hora**. Toda conta é feita pelo código, nunca pela IA (princípio 3).

- **Carga horária:** vem do plano de ensino, do calendário acadêmico ou digitada à mão. O estudante pode editar a carga horária, o limite e as horas de falta de cada aula.
- **Marcas por aula:** "fui", "faltei" (todas as horas da aula), "faltei parte" (horas digitadas) e "não teve aula" (o professor faltou).
- **Marca só em aula que já chegou** (decidido com o autor): até hoje, hoje incluído. Aula futura recusa a marca; limpar é permitido em qualquer data.
- **"Faltei parte"** pede um número inteiro de horas, de 1 até as horas da aula. Trocar por outra marca apaga essas horas.
- **Chegar atrasado não conta falta.**
- **"Não teve aula", feriado e aula cancelada não diminuem a carga horária nem o limite.**
- **Unidade: hora de relógio.** Cada aula conta como 60 min por hora, mesmo que a faculdade use aula de 50 min. A hora de cada aula é a duração do horário cadastrado (08:00–12:00 = 4 h), arredondada para a hora inteira mais próxima (meia hora arredonda para cima: 3 h 30 min = 4 h; 3 h 20 min = 3 h), e pode ser editada aula a aula. **Sem campo de minutos por hora-aula** (decidido com o autor).
- **Conta:** horas que podem faltar = (1 − presença mínima) × carga horária; faltas permitidas = piso(horas que podem faltar ÷ horas de cada aula). A tela mostra as horas que restam e o equivalente em aulas.
- **Exemplo:** 60 h e presença mínima de 75% → 15 h podem faltar; com aulas de 4 h, 3 faltas.
- **Horas de cada aula, na conta de faltas permitidas:** a duração mais comum entre as aulas da disciplina, sem as "não teve aula"; no empate, a maior, que promete menos faltas.
- **Situação:** `ok`; `at_limit` (ainda dentro do limite, mas mais uma aula típica o estoura); `exceeded`. Faltar exatamente o limite ainda é estar dentro.
- **Aula sem marca não conta como falta** (decidido com o autor). O resumo devolve `unmarkedPastLessons`, quantas aulas até hoje (hoje incluído) estão sem marca, para a tela avisar; aula futura nunca entra. A data de hoje é um parâmetro.
- **Horas corrigidas:** `lessons.hours_override`, quando existe, vale no lugar da duração do horário em toda a conta (inteiro, de 1 a 24). Mudar as horas, ou voltar à duração do horário, é recusado quando a aula ficaria com menos horas que o "faltei parte" já marcado.
- **Mudança que apagaria marcas de presença ou horas corrigidas avisa e pede confirmação, não recusa** (decidido com o autor). Mudar um horário, as datas do semestre ou acrescentar um feriado tira aulas, e o que o estudante digitou nelas iria junto. A gravação conta antes, na mesma transação, quantas aulas com marca, com `hours_override` ou com os dois sairiam, cada aula uma vez (`countMarkedLessonsLostBySlotChange()` e `countMarkedLessonsLostByHoliday()`, `src/db/lost-marks.ts`; regra pura `countLostMarks()`). Se houver alguma, nada muda e a ação responde `{ needsConfirmation: true, lostMarks: N }`; o mesmo formulário com `confirmLostMarks=true` aplica. Os nomes `lostMarks` e `confirmLostMarks` ficaram do tempo em que só a marca contava: N é o total de aulas, também as que só têm horas corrigidas. A frase (`lostMarksMessage()`) cita as horas corrigidas só quando alguma dessas aulas as tem.
- **Sem carga horária ou sem presença mínima, o app não chuta** (nem supõe 75%): `attendanceSummary()` devolve `{ known: false }` e diz o que falta.
- A leitura do plano pede a carga horária desde o passo 2 da etapa 3 (`workloadText`, e a página em `workloadPage`); o limite de faltas (`absenceLimit`) continua sendo só texto copiado, e a presença mínima sai dele por código, na revisão (seção 7.3).

## 10. Diagramas UML

O Mermaid não tem diagrama de casos de uso nativo, então o primeiro é um fluxograma equivalente. O diagrama de classes usa os nomes do glossário (seção 6), os mesmos do código.

### Casos de uso

```mermaid
flowchart LR
  E([Estudante])
  IA([Serviço de IA])
  subgraph App
    U1((Gerenciar semestre e disciplinas))
    U2((Enviar arquivo))
    U3((Revisar extração))
    U4((Ver calendário))
    U5((Calcular média))
    U6((Ver história e mapa))
    U7((Perguntar e praticar))
  end
  E --- U1
  E --- U2
  E --- U3
  E --- U4
  E --- U5
  E --- U6
  E --- U7
  U2 -. include .-> U3
  U2 --- IA
  U6 --- IA
  U7 --- IA
```

### Classes do domínio

```mermaid
classDiagram
  User "1" *-- "*" Term
  Term "1" *-- "*" Course
  Term "1" *-- "*" Event
  Course "0..1" o-- "*" Event
  Course "1" *-- "*" ScheduleSlot
  Course "1" *-- "*" Lesson
  Course "1" *-- "*" Assessment
  Term "1" *-- "*" Material
  Course "0..1" o-- "*" Material
  Course "1" *-- "*" Topic
  Course "1" *-- "*" Task
  Course "1" *-- "*" Conversation
  Conversation "1" *-- "*" Message
  Material "1" *-- "*" Page
  Lesson "0..1" o-- "*" Material
  Topic "0..1" o-- "*" Topic : subtopics
  Topic "*" -- "*" Material
  Topic "1" *-- "*" Attempt
  Topic "1" *-- "*" Question
  Topic "1" *-- "*" Flashcard
  Assessment "*" -- "*" Topic
  Assessment "0..1" -- "0..1" Event
  class Course {
    +name
    +gradingRule
    +partialAverage()
    +requiredGrade()
  }
  class Material {
    +file
    +hash
    +uploadedAt
  }
  class Topic {
    +name
    +status
    +position
  }
```

### Sequência: envio de arquivo

```mermaid
sequenceDiagram
  actor E as Estudante
  participant W as Interface
  participant S as Servidor
  participant IA as Provedor de IA
  participant DB as Banco
  E->>W: envia arquivo e escolhe "Ler horário" ou "Ler plano"
  W->>S: upload
  S->>DB: salva material e cria tarefa (pendente)
  S-->>W: responde na hora
  Note over S: processador no servidor, uma tarefa por vez
  S->>IA: extrair
  alt resposta válida
    IA-->>S: dados estruturados
    S->>DB: guarda rascunho (aguardando revisão)
    E->>W: abre a revisão, corrige e confirma
    W->>S: confirmação
    S->>DB: salva horários, eventos e avaliações
  else limite, rede ou servidor
    S->>DB: volta para pendente, com espera crescente
  else falhou de vez
    S->>DB: marca como falhou
    S-->>W: cadastro manual
  end
```

### Estados da leitura da IA (Tarefa da IA)

O material não tem estes estados: ele só registra o arquivo, que nunca é descartado.

```mermaid
stateDiagram-v2
  [*] --> Pendente : estudante escolhe "Ler horário" ou "Ler plano"
  Pendente --> Rodando : processador pega a tarefa
  Rodando --> Pendente : 429, rede ou servidor (até 5 tentativas, espera até 15 min)
  Rodando --> Pendente : app reiniciou no meio ou não gravou o resultado (conta como tentativa)
  Rodando --> Rodando : resposta fora do formato (1 nova tentativa)
  Pendente --> Descartada : estudante cancela (o arquivo fica)
  Rodando --> Descartada : estudante cancela (a resposta é jogada fora)
  Rodando --> AguardandoRevisao : resposta válida
  Rodando --> Falhou : tentativas esgotadas ou erro definitivo
  Falhou --> Pendente : estudante pede "Tentar de novo" (tentativas zeradas)
  Falhou --> Concluida : cadastro manual
  Falhou --> Descartada : estudante dispensa (o arquivo fica)
  AguardandoRevisao --> Concluida : estudante confirma
  AguardandoRevisao --> Descartada : estudante descarta (o arquivo fica)
  Concluida --> [*]
  Descartada --> [*]
```

## 11. Fluxos da IA

Cada fluxo é uma função com entrada e saída definidas, sem agentes autônomos.

| Fluxo | Entrada | Saída |
| --- | --- | --- |
| Classificar | arquivo + lista de disciplinas | tipo, disciplina e data da aula sugeridos |
| Ler horário | imagem ou PDF | horários por disciplina |
| Ler plano de ensino | PDF | avaliações (data e peso como escritos), carga horária como escrita, regra de média como texto copiado e também em partes, com as avaliações de cada parte, contradições do plano, faltas como texto copiado. Tópicos: a etapa 4 lê o plano de novo |
| Propor regra de média | o texto da regra copiado do plano e os nomes e tipos das avaliações da disciplina (nunca o arquivo nem as notas) | a regra como está escrita: escala, aprovação, componentes (peso, mínimo, partes, descarte), substitutiva, recuperação e uma frase sobre o que não está claro |
| Ligar material | material + tópicos | tópicos relacionados, com página |
| Contar a história | resumo anterior + material da aula | trecho da aula e ligação com o que veio antes |
| Resumir tópico | trechos dos materiais | resumo com fontes |
| Chat | pergunta + trechos da disciplina | resposta com fontes |
| Resolver lista | arquivo | questões, explicações, gabarito, nível de certeza |

### Regras

- A IA só lê quando o estudante pede ("Ler horário", "Ler plano"). Nada de classificar todo envio antes da etapa 4.
- Toda saída estruturada é validada com Zod. Falhou: tentar mais uma vez e depois abrir o cadastro manual.
- Erro 429, de rede ou do servidor do provedor (500, 503) conta nas 5 tentativas, com espera crescente até no máximo 15 minutos. Erro definitivo (400, 402, 403, chave inválida) vai direto para "falhou".
- **Exceção: limite diário.** Um 429 que diz "per day", ou que pede para esperar mais de 1 hora, primeiro passa para o próximo modelo da lista (`GEMINI_MODEL`, passo 15); quando não sobra nenhum, vai direto para "falhou", com a mensagem "O limite diário da IA acabou. Tente de novo mais tarde (em cerca de N h)." Esperas de minutos não adiantam. "Tentar de novo" continua lá.
- **A leitura do plano já traz a regra em partes** (decidido com o autor), na mesma chamada. O campo `rule` usa o esquema, as instruções (`ruleFieldInstructions()`) e a conversão (`proposalToEditor()`) de "Propor regra com IA"; só muda quem entra em cada parte, porque ali as avaliações estão na mesma resposta.
  - **A IA interpreta, o código faz as contas.** Só em `rule` ela interpreta o texto: siglas ("MP"), "as provas", "os trabalhos", texto mal escrito, sem vocabulário fixo. Os números vêm como estão escritos. As instruções trazem seis exemplos inventados; nenhum é um caso do `ai:measure`.
  - **Não chuta:** o que não dá para entender vai `null`. "Média" sem o tipo vira média simples, com "Confira".
  - **Regra que não cabe no modelo** (menor entre notas, condição que muda a fórmula, média geométrica, exame que entra em média com a nota anterior): `unsupportedReason` diz o motivo, e nada é proposto. Vale também para "Propor regra com IA".
  - **`contradictions`:** onde o plano se contradiz sobre as avaliações ou a média, uma frase para cada; a IA não escolhe um lado.
  - **Regra fora do formato não derruba a leitura:** vira `null`, as avaliações ficam, e o terminal diz quais campos falharam (`ruleLogText`).
  - **Risco conhecido:** o esquema do plano passou de 815 para 2.591 caracteres e tem quatro níveis. O Gemini recusa com 400 esquema complexo demais (seção 4), sem número publicado; ainda não foi conferido com um modelo de verdade.
- **Propor regra de média** (`src/ai/grading-rule.ts`): todo valor vem como texto escrito ("30%", "3"), e quem converte é o código. O que o texto não diz vem `null`, inclusive "exige documento" e "vale no lugar de quê". O trecho vai entre `<<<TEXTO>>>` e `<<<FIM>>>`; sinais `<<<` e `>>>` que já estejam nele são retirados. O esquema tem só três níveis, para o Gemini não o recusar.
  - **Com as avaliações da disciplina** (decidido pelo autor): depois do trecho, entre `<<<AVALIAÇÕES>>>` e `<<<FIM>>>`, vai um JSON com o nome e o tipo ("prova" ou "trabalho") de cada uma, **nunca a nota, a data ou o peso**. A IA copia os nomes nas partes, com as mesmas instruções da leitura do plano (`ruleFieldInstructions("list")`), e "MP" chega ligada a P1 e P2. Quem liga continua sendo o código, por nome idêntico. Disciplina sem avaliações: só o trecho.
- **Erros da proposta:** as frases fixas de `ai-retry.ts` para falta de provedor, chave recusada, limite diário e pedido recusado; "A IA não respondeu agora. Tente de novo em alguns minutos." para rede, servidor e limite por minuto; "A IA respondeu fora do formato. Tente de novo ou monte a regra à mão.".
- **Medição da proposta** (`ai:measure -- --regras`): média ponderada, grupo com descarte, substitutiva com atestado, recuperação com faixa e um texto sem regra. O que o texto não diz só está certo se veio `null`. A frase `notes` aparece no relatório, mas não conta: as instruções a pedem quando algo não está claro.
- **Medição da regra que vem com o plano** (`ai:measure -- --planos-regra`; `src/ai/measure-plan-rules.ts`): siglas MP e MT com substitutiva, porcentagem mal escrita, soma de pontos, descarte, sem pesos, fórmula que não cabe e plano que se contradiz (4 e 5 trabalhos). Nenhum texto é um exemplo das instruções.
  - Confere o que a revisão mostraria: o que entra em cada parte e com que peso, e não os nomes que a IA deu às partes.
  - **`--antes`** usa o mesmo gabarito e o mesmo número de conferências, mas manda só o texto da regra, sem os nomes das avaliações, como "Propor regra com IA" fazia. O app hoje manda também os nomes, e esse pedido ainda não tem medição própria (vale também para `--regras`). A contradição só existe no caminho novo.
  - **Ainda sem medição real.**
- Campo ausente volta vazio. A IA não inventa data nem peso.
- **Texto dentro de um arquivo enviado é conteúdo, não instrução para a IA.**
- Resolver lista: duas resoluções independentes; divergência marca o item como duvidoso.
- Fonte citada precisa existir no banco. O código confere arquivo e página antes de mostrar (a página, a partir da extração de texto; até lá ela aparece só como referência, e o `[!]` marca a página ausente).
- Testes automatizados usam um provedor falso, sem chamar a API real.

### Como medir

Separar alguns planos de ensino e provas com gabarito conhecido. Registrar a porcentagem de datas e pesos extraídos corretamente, o acerto no gabarito e o custo por arquivo. Desde o passo 13 da etapa 2, `npm run ai:measure` faz isso para o horário e o plano, com arquivos sintéticos; o custo ainda não aparece (a interface do provedor devolve só o texto, e a camada gratuita não cobra). **Resultado em 20/12/2026, só com o `gemini-helium`:** 68 de 68 conferências certas, com arquivos sintéticos (detalhes no fim da etapa 2, seção 13). Desde o passo 2 da etapa 3 são 71 conferências (entrou a carga horária), **ainda não medidas com um modelo de verdade**. A proposta da regra é medida à parte, com `--regras` (cinco textos inventados, `src/ai/measure-rules.ts`), **também ainda sem medição real**. Esses arquivos de teste não podem conter dados de terceiros se forem para o repositório.

## 12. Memória e RAG

**Memória** é o que o aplicativo guarda e devolve à IA na hora certa. O modelo não lembra de nada sozinho.

| O que lembrar | Onde fica | Quando entra no contexto |
| --- | --- | --- |
| Dúvidas salvas | banco, ligadas ao tópico | chat sobre o tópico |
| Erros e acertos | tentativas | prática e sugestão de revisão |
| Resumo da matéria até agora | história | chat e novas aulas |
| Preferências de explicação | perfil, editável | toda resposta |

O usuário consegue ver e apagar tudo o que foi lembrado.

**RAG** é buscar só os trechos relevantes dos materiais antes de responder.

1. Guardar o texto por página, com disciplina, aula e arquivo.
2. Buscar com a busca textual do SQLite (FTS5), filtrando pela disciplina.
3. Montar um conjunto de perguntas com a página correta conhecida e medir o acerto.
4. Só então testar embeddings, e adotar se o número melhorar.

## 13. Etapas

Cada etapa termina com algo utilizável.

| Etapa | Entrega | Pronta quando |
| --- | --- | --- |
| 1. Base | Semestres, disciplinas, envio de arquivos | Um arquivo enviado aparece na disciplina após reiniciar o app |
| 2. Calendário | Leitura de horário e plano, tela de revisão, calendário com semana e mês (seção 7.5) | Um semestre real é montado só corrigindo detalhes |
| 3. Notas | Formulário, média, "quanto preciso", presença por aula (seção 9) | Testes cobrem substitutiva, descarte, mínimo e recuperação |
| 4. Tópicos | Tópicos ligados aos materiais e história da matéria | Clicar no tópico abre o material na página certa |
| 5. Mapa mental | Visão em mapa com painel lateral | Edições e posições persistem |
| 6. Chat e prática | Chat com fontes, resolução de listas, tentativas | O status do tópico muda conforme os acertos |
| 7. Revisão | Flashcards com revisão espaçada | US13 |
| 8. Tarefas | Prazos e lembretes | US14 |
| 9. Agenda | Exportar `.ics`; depois sincronizar pela API do Google | US15 |
| 10. Colegas | Login, hospedagem e banco Postgres | US16 |

Para a etapa 10 não virar reescrita: todo dado pertence a um usuário desde a etapa 1, e arquivos e busca ficam atrás de interfaces próprias. Mesmo assim, parte será refeita: no Drizzle o esquema é escrito por banco (`sqliteTable` ≠ `pgTable`), as migrações do SQLite não servem no Postgres e a FTS5 precisará ser trocada. Antes de convidar colegas, avisar como a IA gratuita usa o conteúdo enviado.

### Etapa 1 em detalhe

1. **Esqueleto:** `create-next-app` (TypeScript, Tailwind, App Router, `src/`) e `shadcn init`. Scripts `dev` e `start` com `-H 127.0.0.1`. `.env.example` com `DATA_DIR` e `MAX_UPLOAD_MB`.
2. **Banco:** tabelas `users`, `terms`, `courses` e `materials`, seguindo as convenções da seção 4. Criação do usuário único (e-mail vazio). Scripts `db:generate` e `db:migrate`.
3. **Armazenamento:** interface `FileStorage` (`save`, `read`, `delete`) com implementação local em `data/files/<id>`.
   - `save` grava num arquivo temporário, chama `sync()` (o arquivo fica no disco mesmo se faltar luz logo depois) e só então cria o nome final com `link`, que nunca sobrescreve outro arquivo. Depois sincroniza a pasta. Arquivo pela metade nunca fica com o ID de verdade, ID repetido dá erro e, se algo falhar no meio, nenhum arquivo sobra.
   - `read` devolve um stream (`ReadableStream`), não o arquivo inteiro na memória; o passo 5 o entrega direto na resposta. Lança `FileNotFoundError` antes de enviar qualquer byte se o arquivo não existir.
   - Ao iniciar (`LocalFileStorage.open`), apaga arquivos temporários com mais de 1 hora, que só sobram se o app caiu no meio de uma gravação.
   - Sistema de arquivos sem hard links: `save` falha com `HardLinksNotSupportedError`, mensagem clara pedindo outra pasta em `DATA_DIR` (ver seção 5).
   - `delete` não reclama de arquivo que já não existe, para a limpeza após falha do banco poder sempre chamá-lo.
   - Só aceita ID no formato UUID: nenhum valor consegue apontar para fora da pasta.
4. **Envio:** `POST /api/materials` valida, nesta ordem, tamanho, assinatura (PDF, JPEG, PNG, WebP, checada à mão, sem biblioteca) e hash SHA-256 (repetido: 409, reenvio com `allowDuplicate=true`). Grava o arquivo, depois o banco; se o banco falhar, apaga o arquivo. O material entrava direto como confirmado; desde a etapa 2 ele não tem estado (só registra o arquivo).
   - Formulário `multipart/form-data` com os campos `file`, `termId`, `courseId` (opcional) e `allowDuplicate` (`"true"` para enviar mesmo repetido), validados com Zod.
   - Antes de ler o corpo: origem (403), `Content-Length` obrigatório (411) e no máximo o limite mais 64 KB de folga do formulário (413).
   - Depois: semestre do usuário e disciplina desse semestre (404), arquivo vazio (400), tamanho (413), assinatura (415), repetido (409, com o material anterior: nome, semestre, disciplina e data). Sucesso: 201 com o material. Erros em JSON: `{ error: { code, message } }`, mensagem em português.
   - O tipo salvo vem dos bytes, nunca da extensão nem do navegador. Imagens exigem a assinatura no byte 0 e são conferidas primeiro; o `%PDF-` é procurado nos primeiros 1024 bytes, como fazem os leitores de PDF, porque alguns escaneados têm bytes antes do cabeçalho. O nome original é limpo (sem caracteres de controle, até 255 caracteres) e só serve para mostrar.
   - Repetido = mesmo SHA-256 em qualquer material do usuário, em qualquer semestre.
   - `MAX_UPLOAD_MB` pode baixar o limite, nunca passar de 20.
   - A regra fica em `uploadMaterial()` (`src/services/upload-material.ts`), que recebe banco e armazenamento como parâmetros; a rota só traduz para HTTP. Os testes simulam a falha do banco com um gatilho (`RAISE(ABORT)`) no próprio SQLite.
5. **Visualização:** `GET /api/materials/[id]/file` devolve o arquivo com o tipo salvo, `Content-Disposition: inline` e `X-Content-Type-Options: nosniff`, depois de conferir que o material é do usuário atual.
   - Material de outro usuário responde **404, igual a um que não existe** (não 403): a resposta não revela que o material existe. ID que não é UUID também é 404.
   - Nome com acento vai duas vezes no `Content-Disposition`: `filename="..."` aproximado em ASCII e `filename*=UTF-8''...` com o nome real codificado (RFC 6266 e 8187).
   - `Content-Security-Policy: sandbox`: mesmo que um arquivo fosse exibido como página, rodaria sem scripts e sem acesso à origem do app. Conferido: PDF abre no Firefox e no Chrome com `sandbox`. `Cross-Origin-Resource-Policy: same-origin`: outro site não consegue embutir o arquivo (`<img>`, `<embed>`); abrir direto ou pelas páginas do app continua funcionando. `Cache-Control: private, no-store`.
   - O arquivo vai por stream (`FileStorage.read`), sem carregar tudo na memória. **Sem `Content-Length`:** o Next descarta esse cabeçalho nas respostas de rota e envia em pedaços (`Transfer-Encoding: chunked`), porque o corpo pode ter sido alterado no caminho.
   - Rotas de leitura conferem só o `Host` (`isLocalHost`), contra DNS rebinding; um link vindo de outro site pode abrir o arquivo, mas esse site não consegue ler o conteúdo.
   - Linha sem arquivo no disco (não deveria acontecer): 404 `file_missing` e registro no log do servidor.
6. **Telas:** menu lateral (seletor de semestre, disciplinas, "+ Disciplina"), novo semestre (nome, início e fim), nova disciplina (nome, professor opcional), renomear semestre e disciplina, e página da disciplina com os materiais (lista, envio com a pergunta de arquivo repetido, abrir). Visual refeito depois, com cartões com degrau (seção 16).
7. **Testes (Vitest):** assinatura e tamanho do arquivo, validação Zod de semestre e disciplina, armazenamento em pasta temporária, escolha do semestre atual (com sobreposição), e falha simulada no banco durante o envio conferindo que o arquivo foi apagado.
8. **Documentação:** comandos na seção 6 e, em `docs/testes.md`, o roteiro manual do critério "Pronta quando" (enviar, reiniciar, abrir).

### Etapa 2 em detalhe

Cada passo termina em algo testável. O autor aprova um passo antes do próximo.

1. **Documentação** do Gemini e do `instrumentation.ts` (feito em 10/12/2026; resultado na seção 4 e abaixo).
2. **Regra pura `generateLessons()`** (feito em 10/12/2026): horários com validade, período do semestre e feriados → aulas. Testes: semestre que começa e termina no meio da semana, aula no primeiro e no último dia, feriado, troca de horário a partir de uma data (sem aula repetida no dia da troca), validade além do semestre, duas aulas da mesma disciplina no mesmo dia, disciplina sem horário e datas iguais em qualquer fuso do computador.
3. **Banco** (feito em 13/12/2026): `schedule_slots` (com validade), `lessons`, `events` (prova, trabalho, feriado, outro), `assessments` (nome e peso, ligados ao evento; notas ficam para a etapa 3) e `ai_jobs`. Migração `0001_stage2_calendar_tables`, consulta `syncTermLessons()` (`src/db/lessons.ts`) e testes de integridade.
   - **Material sem estado:** a coluna `review_status` saiu, e com ela a etiqueta "Confirmado" da lista de materiais (todo envio era "confirmado"). A etiqueta voltou no passo 9, com o estado da leitura da IA.
   - **Horário:** dia da semana de 1 a 7, horas `HH:MM` com fim depois do início, validade opcional com fim igual ou depois do início, e o arquivo de origem (o print do horário), se houver.
   - **Aula:** disciplina, horário de origem e data; hora e local vêm do horário. Única por (horário, data). Chave estrangeira composta `(slot_id, course_id)` → `schedule_slots(id, course_id)`: o horário é da mesma disciplina. Título e resumo entram na etapa 4.
   - **`syncTermLessons()`** recalcula as aulas de um semestre com `generateLessons()` (horários das disciplinas e feriados da tabela de eventos) e compara pelo par (horário, data): só insere as que faltam e apaga as que sobram, então as aulas que continuam mantêm o ID. Assim, as ligações com materiais (etapa 4) não se perdem a cada recálculo. Uma transação síncrona. Por isso a troca de horário do passo 12 não precisou de um recálculo próprio: as aulas passadas já ficam iguais na comparação.
   - **Evento:** tipo (`exam`, `assignment`, `holiday`, `other`), título e data. Feriado nunca tem disciplina; prova e trabalho sempre têm; "outro" pode ter ou não. Disciplina e arquivo de origem do mesmo semestre, por chaves estrangeiras compostas (`courses(id, term_id)` e `materials(id, term_id)`). Página de origem só com arquivo de origem, e a partir de 1.
   - **Avaliação:** nome único na disciplina (`name_key`), peso opcional (a IA não inventa peso) como fração de 0 a 1, igual à regra de média da seção 9 (0,3 = 30%), evento opcional (sem data, sem evento) e arquivo e página de origem. O evento é da mesma disciplina e do mesmo tipo (chave composta `(event_id, course_id, kind)` → `events(id, course_id, kind)`, desde a migração 0003) e tem no máximo uma avaliação. O tipo (`exam` ou `assignment`) fica na própria avaliação, para a avaliação sem data não perdê-lo.
   - **Tarefa da IA:** fluxo (`schedule`, `syllabus`), estado (os seis do diagrama da seção 10), tentativas por limite, rede ou servidor, respostas fora do formato (contadas à parte, porque têm uma só nova tentativa), próxima tentativa (instante em ms), rascunho em JSON (o banco confere com `json_valid`), erro e data de atualização. "Aguardando revisão" exige rascunho. **Uma leitura aberta por material:** índice único parcial em `material_id` para os estados pendente, rodando e aguardando revisão; depois de falhar, concluir ou descartar, pode-se pedir outra.
   - A trava do processador (passo 7) ganha sua tabela no próprio passo 7, porque só ele a usa (migração 0004).
4. **Cadastro manual** (feito em 13/12/2026): horário por disciplina, provas e trabalhos (data e peso), feriados; as aulas são geradas sozinhas. Recusa horários que conflitam (seção 8), com mensagem dizendo qual horário conflita; a regra de conflito é pura, em `src/domain/`, e serve também ao passo 10. Pronto quando um semestre é montado sem IA (princípio 4).
   - **Antes, migração `0002_stage2_same_term_sources`:** `term_id` e chaves compostas em `schedule_slots` e `assessments` (seção 4), com as aulas copiadas e recriadas com os mesmos IDs, porque a tabela de horários precisou ser recriada.
   - **Conflito:** `slotsConflict()` e `findSlotConflict()` em `src/domain/slot-conflict.ts`. As validades são comparadas só dentro do semestre (vazia = semestre inteiro); horas que só se encostam não conflitam; a troca de horário (antigo até a véspera, novo a partir da data) não conflita, mas validades que dividem um dia conflitam. A mensagem usa `describeSlot()`: "segunda, 08:00–10:00, o semestre inteiro".
   - **Gravação:** `src/db/calendar.ts`. Criar ou remover horário e feriado roda numa transação que chama `syncTermLessonsIn()`, a versão de `syncTermLessons()` para uma transação já aberta: o horário e as aulas mudam juntos ou nada muda. A checagem de conflito fica dentro da mesma transação.
   - **Formulários** (`src/actions/calendar.ts`, esquemas em `src/domain/schemas.ts`): datas de validade, feriado e avaliação precisam estar dentro do semestre; o peso é digitado em porcentagem ("30" ou "12,5") e gravado como fração. Avaliação sem data não tem evento, mas guarda o tipo; com data, ganha o evento de prova ou trabalho com o mesmo nome e tipo.
   - **Telas:** na disciplina, as seções Horário (com o número de aulas geradas por horário) e Avaliações (com a soma dos pesos, em texto neutro), antes de Materiais; no semestre, a seção Feriados (desde a revisão do passo 5, no topo da tela Calendário). Adicionar é por diálogo; remover pede confirmação dizendo o que sai. (Desde as abas, etapa 3, as Avaliações ficam na aba Notas.)
   - **Edição** (depois da revisão do passo 4): lápis em cada linha, com o diálogo já preenchido. Horário editado passa pela mesma checagem de conflito (contra os outros horários da disciplina) e recalcula as aulas na mesma transação: mudar dia ou validade move as aulas; mudar só hora ou local mantém os IDs, porque hora e local vêm do horário. Feriado editado recalcula as aulas da data antiga e da nova. Avaliação editada mantém o evento junto: cria quando aparece data, atualiza nome, tipo e data, e apaga quando a data some. Como o SQLite confere a chave `(event_id, course_id, kind)` a cada comando, a troca de tipo primeiro desliga o evento, atualiza os dois e liga de novo.
   - **Migração `0003_stage2_assessment_kind`:** coluna `kind` em `assessments`, preenchida pelo tipo do evento ligado; avaliação sem data vira `exam`, porque o tipo dela não tinha sido gravado (dá para corrigir na edição). SQL editado à mão, como a 0002, com teste de migração com dados.
   - Trocar o horário no meio do semestre: botão "Trocar a partir de…" da linha (passo 12), que encerra o antigo na véspera e cria o novo na data. "Editar" muda o horário inteiro, inclusive as aulas passadas.
   - **Feriados nacionais** (depois da revisão do passo 5): botão "Adicionar feriados nacionais" na seção Feriados. `brazilianHolidaysBetween()` (`src/domain/br-holidays.ts`, regra pura) calcula os do período: fixos (01/01, 21/04, 01/05, 07/09, 12/10, 02/11, 15/11, 20/11 desde 2024 pela Lei 14.759/2023, 25/12) e móveis pela Páscoa (`easterSunday()`, algoritmo de Meeus/Jones/Butcher): Sexta-feira Santa, e Carnaval (segunda e terça) e Corpus Christi como ponto facultativo. O diálogo mostra a lista para confirmar: feriados marcados, pontos facultativos desmarcados, datas que já têm feriado visíveis mas travadas. O servidor recebe só as datas marcadas e recalcula a lista a partir do semestre (não confia em nomes vindos da tela); `addHolidays()` ignora as datas que já têm feriado e recalcula as aulas na mesma transação.
5. **Lista por semana** (feito em 13/12/2026): aulas, provas e trabalhos do semestre agrupados por semana, com feriados. O item "Calendário" do menu passa a abrir essa lista.
   - **Rota** `/terms/[termId]/calendar`. Consulta `listTermAgenda()` (`src/db/calendar.ts`): aulas com hora e local do horário, feriados e os outros eventos, com o peso da avaliação ligada. Agrupar é regra pura, `groupByWeek()` em `src/domain/week-agenda.ts`, com testes.
   - **Semanas de segunda a domingo**, da semana do início à semana do fim do semestre, inclusive as vazias ("Nada nesta semana"). O título é o período ("14/12 a 20/12"), não um número: o cartão de andamento conta semanas a partir do dia do início, e os dois números não bateriam quando o semestre começa no meio da semana. Um item fora do semestre alarga a lista em vez de sumir.
   - **Cada dia** só aparece se tiver algo: primeiro o feriado, depois provas e trabalhos, depois as aulas por hora. A aula mostra o selo da disciplina, as horas, o nome e o local.
   - **Feriado** em caixa tracejada, ícone e as palavras "Feriado: …" e "Sem aula neste dia"; desde a cor "sem aula" (seção 16), com o fundo e a borda dela.
   - **Semana atual** em destaque com o azul de "onde você está" (`link-edge` na borda, `link-soft` no topo, "Esta semana" em `link`), e "hoje" ao lado do dia. A página abria já rolada até ela; desde a tela nova (seção 7.5), a lista por dia mostra só a semana escolhida, no celular.
   - O menu só ativa "Calendário" quando há um semestre; "Hoje" continua desativado.
   - **Feriados no topo** (depois da revisão do passo 5): a seção Feriados saiu da página do semestre e fica acima das semanas, com os mesmos diálogos (adicionar, editar, remover, feriados nacionais).
   - **Tela nova** (depois da revisão do passo 7): tabela da semana, grade do mês e caixa de feriados, seção 7.5.
6. **Interface `AiProvider` e provedor falso** (feito em 13/12/2026); esquemas Zod do horário e do plano; normalização em código (datas em ISO, ligação de disciplinas por `name_key`, marcas `[!]`; data fora do semestre ganha `[!]` e continua no rascunho, seção 7.3). Testes: campo ausente volta vazio, JSON inválido, texto malicioso dentro do arquivo tratado como conteúdo, pesos que não somam 100%.
   - **Interface** (`src/ai/provider.ts`): `AiProvider.generate()` recebe as instruções, o arquivo (bytes e tipo) **ou** um texto (exatamente um dos dois, garantido pelo tipo `AiInput` e conferido em `callAi()`), o JSON Schema e um `AbortSignal`, e devolve só o texto. Interpretar o JSON e conferir com o Zod é do nosso código (`src/ai/response.ts`), igual para todo provedor. Falhas são `AiError` com o tipo `rate_limit`, `network`, `server` (contam nas 5 tentativas) ou `permanent` (direto para "falhou"). `callAi()` põe o limite de tempo (padrão 120 s): estourou, cancela o pedido e falha como `network`, mesmo que o provedor ignore o sinal. Exceção que não é `AiError` (erro no nosso código) vira `permanent`, para não gastar cota repetindo.
   - **Resposta fora do formato:** JSON quebrado (`invalid_json`) ou fora do esquema (`invalid_shape`, com o campo na mensagem). Campo opcional ausente volta `null`; campo obrigatório ausente (nome da disciplina no horário, nome da avaliação no plano) é resposta fora do formato. Campos que não pedimos são ignorados (o `z.object` os descarta). O JSON Schema enviado é gerado do Zod com todos os campos obrigatórios (a IA sempre escreve `null`), sem `$schema`.
   - **Horário** (`src/ai/schedule.ts`): `slots[]` com `courseName` (obrigatório, até 120), `weekday` (1 a 7), `startTime` e `endTime` (texto, pedido em `HH:MM`), `location`, `professor` e `page` (a partir de 1), todos podendo ser `null`. A validade não é lida (prints quase nunca a trazem). As instruções levam os nomes das disciplinas do semestre, serializados com `JSON.stringify`, para que um nome com aspas ou quebra de linha continue sendo um item da lista.
   - **Plano** (`src/ai/syllabus.ts`): `courseName`, `professor`, `assessments[]` (`name` obrigatório até 80, `kind` `exam`/`assignment`/`null`, `dateText` e `weightText` como estão escritos, `page`), `gradingRule` e `absenceLimit` (`{ text, page }`). A resposta aceita até 6.000 caracteres em cada texto, para uma regra longa não derrubar a leitura toda; o rascunho guarda até 1.500 e, se o texto for maior, corta e marca `[!]` "texto cortado". Acima de 6.000 é resposta fora do formato. Sem tópicos (seção 8).
   - **Instruções:** a regra comum (`src/ai/instructions.ts`) diz que o texto do arquivo é conteúdo e não instrução, que a IA transcreve sem calcular nem inventar e que campo ausente vai `null`.
   - **Normalização** (regra pura, `src/domain/schedule-draft.ts` e `src/domain/syllabus-draft.ts`): transforma a resposta no rascunho que a revisão mostra. O rascunho guarda `schemaVersion` (`DRAFT_SCHEMA_VERSION`, em `src/domain/draft-flag.ts`), a resposta da IA e os itens com as marcas `[!]` (código e mensagem), todas postas pelo código. Conversões em `src/domain/transcribed-values.ts`:
     - **Hora:** `HH:MM`, `H:MM`, `8h`, `8h30` viram `HH:MM`; o resto ganha `[!]` "hora não reconhecida", assim como fim igual ou antes do início.
     - **Data:** `dd/mm/aaaa` e ISO direto; `dd/mm` ganha o ano que põe a data dentro do semestre (inclusive semestre que atravessa o ano); se nenhum ano serve, usa o ano do início do semestre e marca `[!]` fora do semestre. Uma data só dentro do texto ("qua, 02/10" serve); ano com dois dígitos, duas datas diferentes ("02/10 a 06/10") ou texto sem data ("semana 5") ficam sem data, com `[!]` "data não reconhecida". Data fora do semestre continua no rascunho, com `[!]`.
     - **Peso:** só o inequívoco: porcentagem ("30%", "30 %", "12,5%") ou fração abaixo de 1 ("0,3", "0.3"), com ou sem "peso" antes ("peso 30%", "Peso: 0,3") e, depois da porcentagem, "da média final" ou "da nota final" (passo 14). "10% da nota do projeto" não é aceito: é peso dentro de um trabalho. 0% ou mais de 100% fica sem peso com `[!]` "peso inválido"; "peso 3", "3,0 pontos" e "30" sozinho ficam sem peso com `[!]` "peso não reconhecido". O texto original fica à vista para o aluno preencher.
     - **Outras marcas do plano:** sem data, sem peso, tipo não informado (fica "prova"), nome repetido por `name_key`, pesos lidos que não somam 100% (marca da lista, dizendo quantas estão sem peso). Disciplina: arquivo enviado à disciplina fica nela, com `[!]` se o plano parecer de outra; arquivo do semestre é ligado por `name_key`, com `[!]` se nenhuma bater.
     - **Marcas do horário:** campo vazio (dia, início, fim), hora inválida e conflito (`slotsConflict()`, a regra do cadastro manual) com outro item lido ou com um horário já cadastrado, dizendo qual. Disciplina sem correspondência vira **disciplina nova proposta** (uma por `name_key`, com o professor lido), sem `[!]`. Campos extras da resposta (até um `courseId`) são ignorados: a ligação vem só do `name_key`.
   - **Provedor falso** (`src/ai/fake-provider.ts`): respostas programadas (texto, erro de cada tipo, travamento que respeita ou ignora o cancelamento) e guarda os pedidos para o teste conferir. Respostas prontas, boas e ruins, em `src/ai/fake-replies.ts` (dados sintéticos).
7. **Tabela de tarefas e processador** (feito em 13/12/2026): pega uma tarefa por vez; **um processador só**, por uma trava no banco (quem está rodando e até quando, renovada enquanto ele roda): um segundo processador (por exemplo, `npm run dev` e `npm start` juntos) não pega tarefas enquanto a trava estiver válida, e só assume quando ela vence. Teste com dois processadores; espera crescente com teto de 15 minutos; 5 tentativas; resposta inválida com uma nova tentativa; tarefas "rodando" voltam para "pendente" quando o processador obtém a trava (não quando outro ainda a segura); ligado em `src/instrumentation.ts`. Testes com relógio e provedor falsos.
   - **Regra das tentativas** (pura, `src/domain/ai-retry.ts`): `rate_limit`, `network` e `server` contam nas 5 tentativas, com espera de 30 s, 1, 2 e 4 min (dobrando, com até 20% de variação ao acaso, teto de 15 min); na quinta falha, "falhou". `permanent` vai direto para "falhou", sem contar. Resposta fora do formato tem uma nova tentativa na hora; a segunda vai para "falhou" (cadastro manual). A mensagem guardada é fixa por tipo (`failureMessage()`), nunca o texto que o provedor mandou.
   - **Banco** (`src/db/ai-jobs.ts`), cada função numa transação síncrona `immediate`: `acquireAiJobsLock()` pega ou renova a trava (a de outro dono só depois de vencer) e, quando a trava muda de mãos, devolve as leituras "rodando" para "pendente" **com uma tentativa a mais**, do tipo `network` e com a mensagem "A leitura foi interrompida no meio (o app reiniciou)", e a espera de sempre; na quinta, "falhou" (um arquivo que derruba o app toda vez não vira um laço). O próprio dono renova a trava mesmo vencida, se ninguém a pegou: um notebook suspenso no meio da chamada não perde a resposta nem gasta outra; `claimNextAiJob()` pega a mais antiga vencida e a marca "rodando", só para quem tem a trava; `finishAiJob()` grava o resultado só se a trava ainda for dele e a leitura ainda estiver "rodando" (quem perdeu a trava no meio da chamada tem o resultado descartado); `releaseAiJobsLock()` solta a trava.
   - **Processador** (`src/services/ai-processor.ts`): recebe banco, armazenamento, provedor, dono, relógio, sono e sorteio, para os testes controlarem tudo (nenhum teste espera de verdade; o limite de tempo roda nos timers falsos do Vitest). A trava vale 5 min e é renovada antes e depois de cada leitura e a cada volta ociosa (10 s); uma leitura dura no máximo os 120 s do limite. **Resultado que o banco recusa gravar** (disco cheio, por exemplo) não prende a leitura em "Lendo": antes de pegar outra, o processador devolve à fila as próprias leituras "rodando" (`betweenReadings`), com uma tentativa a mais e a mensagem "A leitura foi interrompida no meio (o app não conseguiu gravar o resultado)". Um erro do banco em qualquer ponto do laço vai para o log, e o laço continua. Arquivo acima de 14 MB ou ausente do disco falha sem chamar a IA. Erro inesperado no nosso código vira `permanent`. O log tem só ID, fluxo, tipo do erro, o nome do modelo tentado e, numa resposta fora do formato, quais campos falharam na validação: só o caminho e o código do erro ("assessments.1.page: invalid_type"), até 10 campos, montados em `parseAiResponse()` (`logText`, `src/ai/response.ts`). **Nunca o conteúdo do arquivo, um valor nem a resposta da IA**.
   - **Cancelar uma leitura** (`cancelReading()`, `src/services/cancel-reading.ts`; `cancelReadingAction`): na fila, esperando ou lendo, ela vira "Descartada", e o arquivo fica. Sem estado novo e sem migração.
     - **Primeiro o banco, depois a chamada.** A partir daí nenhuma resposta é gravada: `finishAiJob()` só escreve numa leitura "rodando".
     - **A próxima da fila começa na hora:** `cancelRunningReading()` (`ai-wake.ts`, a mesma ponte por `globalThis`) chama `cancel()` do processador, que solta a chamada pelo `AbortSignal` de `callAi()` (`cancelled`) e segue o laço. Uma resposta que chegue depois não tem mais quem a leia. Só a leitura cancelada é solta, conferida pelo ID.
     - **Não devolve a cota:** o pedido que já saiu pode contar no limite do Google. Cancelada antes da chamada, ela nem sai.
     - **Com dois servidores** no mesmo banco (`npm run dev` e `npm start`), se quem lê é o outro, a resposta também é jogada fora, mas a próxima espera a chamada acabar (até 120 s).
     - Cancelar tarde demais (a resposta já chegou) não muda nada: a tela mostra a revisão.
   - **Inicialização:** `src/instrumentation.ts` só carrega `src/instrumentation-node.ts` no runtime Node. Ele abre o banco por `sharedDb()` (migração faltando: mensagem no terminal e nenhum processador), cria um dono novo a cada partida e roda o laço sem `await`. Ao sair (Ctrl+C incluído), um ouvinte de `exit` solta a trava, para a próxima partida pegá-la na hora; depois de uma queda, ela vence sozinha em 5 min. Sem `AI_PROVIDER`, o provedor é o `UnconfiguredAiProvider`, que falha com `AiNotConfiguredError` (`permanent`), guardado com a mensagem própria "A leitura por IA ainda não está configurada.": a leitura vai para o cadastro manual em vez de esperar na fila. `AI_PROVIDER=gemini` liga o Gemini (passo 11) e `AI_PROVIDER=fake` o provedor de demonstração (passo 10), só para teste manual. Conferido com `npm run dev`: o processador inicia, pega a trava e a solta no Ctrl+C.
   - **Migração `0004_stage2_ai_processor`:** tabela `processor_locks` (nome da trava, dono, quando pegou e até quando vale; `CHECK` de fim depois do início) e, em `ai_jobs`, a coluna `error_kind` (`rate_limit`, `network`, `server`, `permanent` ou `invalid_response`) com `CHECK`: tipo e mensagem andam juntos, e a mensagem tem até 300 caracteres. O erro guarda só o tipo e uma mensagem curta, **nunca o conteúdo do arquivo nem a resposta bruta da IA**. A tabela `ai_jobs` é recriada: SQL editado à mão (o `drizzle-kit` lia um `error_kind` que a tabela antiga não tem), com teste de migração com dados. Um erro antigo sem tipo vira `permanent` e é cortado em 300 caracteres (nenhum código gravava erro antes).
8. **Teste da pré-visualização:** PDF e imagem dentro da página com `Content-Security-Policy: sandbox`, no Chrome e no Firefox. Decide o desenho da tela de revisão (feito em 14/12/2026; escolhido o arquivo ao lado da revisão, seção 7.3).
   - **Como foi testado:** página temporária (fora do Git) com um PDF com texto de duas páginas, um PDF escaneado (só imagem), um JPEG e um PNG, sintéticos, enviados pela rota normal e mostrados pela rota que entrega o arquivo (`/api/materials/[id]/file`, com `Content-Security-Policy: sandbox`, `Cross-Origin-Resource-Policy: same-origin` e `nosniff`), em `<iframe>`, `<object>` e `<embed>`, e `<img>` nas imagens. Chrome 159 e Firefox 162, os dois sem janela.
   - **Resultado:** nos dois navegadores, os três jeitos mostram os quatro arquivos, sem erro no console. O PDF abre no leitor do próprio navegador (o do Chrome e o pdf.js do Firefox), com barra de ferramentas. `#page=2` no fim do endereço abre direto na página 2 nos dois. Imagem em `<iframe>` aparece no tamanho natural no Chrome (com barras de rolagem) e reduzida no Firefox; `<img>`, `<object>` e `<embed>` reduzem nos dois.
   - **Limites do teste:** navegador sem janela não garante o mesmo no navegador de mesa do autor (extensões, leitor de PDF trocado nas configurações), por isso há o roteiro manual; navegador de celular costuma não mostrar PDF dentro da página.
   - **Opções descartadas:** só o botão "Abrir arquivo", sem o quadro (o aluno alternaria entre abas para conferir a origem, princípio 2); e o pdf.js dentro do app (dependência grande, e o PDF passaria a ser lido na origem do app, fora do sandbox). Entre `<iframe>`, `<object>` e `<embed>`, o `<iframe>`: aceita `title` para o leitor de tela e foi o mais previsível.
9. **Envio com leitura:** no diálogo, "Ler horário" ou "Ler plano"; aviso de privacidade na primeira vez e a linha fixa "o arquivo vai para o Google"; a lista mostra Na fila, Lendo, Falhou ou Para revisar, atualizando sozinha. Arquivo acima de 14 MB não oferece a leitura: "grande demais para leitura automática; cadastre à mão". (Feito em 14/12/2026.)
   - **Diálogo de envio:** abaixo do arquivo, "Leitura com IA" com três opções (`ReadingChoice`, `src/components/materials/reading-choice.tsx`, botões de rádio nativos): "Só guardar" (padrão: a IA só lê quando o estudante pede), "Ler horário" e "Ler plano". O botão amarelo vira "Enviar", "Enviar e ler horário" ou "Enviar e ler plano". A linha "Na leitura, o arquivo vai para o Google." fica sempre visível, menos quando o arquivo não pode ser lido. Arquivo acima de 14 MB (`AI_MAX_FILE_BYTES`, `src/domain/ai-reading.ts`) desliga as duas leituras e mostra, no lugar dela, "Grande demais para leitura automática; cadastre à mão."; o arquivo ainda pode ser guardado. **Sem IA configurada** (`aiConfigured()`), no lugar das opções fica "A leitura por IA está desligada" / "Falta configurar a chave. O README explica como. O arquivo será guardado mesmo assim." (`ReadingOff`), e o botão vira "Só guardar o arquivo": o estudante sabe antes de enviar, e nenhuma leitura é pedida (decidido com o autor).
   - **Envio** (`POST /api/materials`): campos novos `aiFlow` (`schedule` ou `syllabus`, opcional) e `acceptAiPrivacy` (`"true"`). `uploadMaterial()` confere, depois da assinatura e antes do arquivo repetido: leitura de arquivo acima de 14 MB é 413 `too_large_for_ai`; primeira leitura sem o aceite é **409 `ai_privacy_required`**, sem salvar nada. A tela mostra o aviso e reenvia com `acceptAiPrivacy=true`, do mesmo jeito que o arquivo repetido reenvia com `allowDuplicate=true` (cada reenvio guarda as respostas anteriores). Material, leitura (`ai_jobs` pendente) e aceite são gravados numa transação só (`insertMaterial()`, `src/db/materials.ts`): o aceite só fica registrado junto com uma leitura, e uma falha no meio não deixa material, leitura nem arquivo. Resposta 201 com `material` e `aiJob` (ou `null`).
   - **Aviso de privacidade:** diálogo "Antes da primeira leitura por IA": o arquivo vai para o Google (Gemini, camada gratuita), que pode usar o conteúdo para melhorar os produtos, e pessoas podem ler; não enviar dados sensíveis, recortar a matrícula dos prints. Botões "Não enviar" e "Enviar para leitura". Aparece uma vez por usuário.
   - **Acordar o processador:** depois de criar a leitura, a rota chama `wakeAiProcessor()` (`src/services/ai-wake.ts`), que corta o sono do processador (`wake()`, em `createAiProcessor()`); sem isso, a leitura esperaria até 10 s. Chamado no meio de uma leitura, `wake()` faz o laço pular o próximo sono, para o aviso não se perder. A ponte é uma função em `globalThis`, porque a rota e o `instrumentation-node.ts` são compilados em pacotes separados. Sem processador no mesmo servidor (outro tem a trava), a leitura espera na fila como antes.
   - **Lista de materiais:** etiqueta com o estado da última leitura de cada material (`latestReadings()`, `src/db/ai-jobs.ts`; texto em `readingBadge()`): "Na fila" e "Lendo" (neutras; "Lendo" com o ícone girando, parado com `prefers-reduced-motion`), "Para revisar" (`uncertain`), "Falhou" (`risk`) e "Confirmado" (`ok`); leitura descartada não mostra nada. "Falhou" mostra embaixo "Leitura do horário: <mensagem>" e o botão "Cadastrar à mão", que leva, na disciplina do arquivo, à seção Horário (`#horario`) ou à aba Notas (`.../grades`) ou, num arquivo do semestre, às Disciplinas (`#disciplinas`), porque horário e avaliações se cadastram por disciplina. O botão só navega: a leitura continua "Falhou". Ao lado, "Dispensar" (passo 10, `dismissFailedReading()`) passa a leitura de "Falhou" para "Descartada": a etiqueta some e o arquivo fica. "Tentar de novo" (passo 11, `retryFailedReading()`) devolve a leitura para a fila. "Na fila" e "Lendo" têm embaixo o botão "Cancelar leitura" (passo 7), num clique só; depois dele, o foco vai para a lista (`ListFocus`). "Para revisar" mostra embaixo "A IA leu o horário. Confira antes de salvar." e o botão "Revisar", que abre a tela de revisão (passo 10).
   - **Ler um arquivo já guardado** (`ReadingButtons`, `src/components/materials/reading-buttons.tsx`; `requestReading()`, `src/services/request-reading.ts`; `readMaterialAction`): embaixo de cada arquivo sem leitura na fila, rodando ou para revisar, os botões "Ler plano" e "Ler horário", só para os tipos que a IA aceita e até 14 MB (`offeredReadings()`, `src/domain/ai-reading.ts`). Valem também depois de uma leitura que falhou, foi confirmada ou descartada: cada pedido cria uma leitura nova.
     - **Ordem:** na disciplina, "Ler plano" primeiro. No arquivo do semestre, "Ler horário" primeiro, e "Ler plano" só quando o semestre tem disciplina, porque o plano é confirmado para uma.
     - **Aviso de privacidade** igual ao do envio: sem o aceite, o servidor responde que falta, sem gravar nada, e a tela pede de novo com ele. Leitura e aceite são gravados juntos. Depois, abre a tela da leitura.
     - **Uma linha só acima da lista:** "Na leitura, o arquivo vai para o Google." ou, sem IA configurada (`aiConfigured()`, `src/config.ts`), "A leitura por IA ainda não está configurada.", com os botões desligados (`aria-disabled`, focáveis). O servidor confere de novo.
   - **Menu "⋯" de cada arquivo** (`MaterialMenu`, `src/components/materials/material-menu.tsx`; ações em `src/actions/materials.ts`): "Renomear" (só o nome mostrado, limpo como no envio), "Mover para outra disciplina" (as outras do semestre ou "Arquivo do semestre (sem disciplina)"; some quando não há para onde ir) e "Apagar arquivo".
     - **A pergunta de apagar** diz o que se perde (`fileRemovalLines()`, `src/domain/removal-text.ts`): a leitura na fila, em andamento ou para revisar, que sai junto; quantas avaliações ficam sem o link para ele; e se a regra copiada do plano deixa de aparecer. A conta vem de `withUses()`.
     - **Foco:** volta para o "⋯"; se a linha sumiu, vai para a lista (`ListFocus`).
   - **Atualização sozinha:** enquanto alguma leitura da lista está "Na fila" ou "Lendo", `ReadingAutoRefresh` chama `router.refresh()` a cada 3 s (só com a aba visível) e para quando nenhuma está ativa. Sem rota nova e sem conexão aberta: a página é montada de novo no servidor, que é local.
   - Sem provedor configurado (`AI_PROVIDER` vazio), o provedor é o `UnconfiguredAiProvider`: a tela não oferece leitura e, se uma for pedida mesmo assim (a que já estava na fila, por exemplo), termina em "Falhou" com "A leitura por IA ainda não está configurada." e o botão "Cadastrar à mão". Conferido no Chrome sem janela: aviso na primeira leitura e não na segunda, "Falhou" cerca de 1 s depois do envio, e uma leitura "Na fila" virando "Falhou" sem recarregar a página.
   - **Migração `0005_stage2_ai_privacy`:** coluna `ai_privacy_accepted_at` em `users` (instante em ms, vazia até o primeiro aceite). O aceite fica no usuário, não no navegador: na etapa 10, cada colega aceita o seu.
10. **Tela de revisão:** itens editáveis, `[!]` (inclusive data fora do semestre, que aparece e não é descartada), página de referência; disciplinas novas propostas pelo horário; horários que conflitam entre si ou com os já cadastrados aparecem marcados e impedem o Confirmar até serem resolvidos; segundo plano da mesma disciplina: atualiza a avaliação que já existe só no que o estudante confirma (seção 7.3); Confirmar grava tudo numa transação; Descartar mantém o arquivo. (Feito em 20/12/2026.)
   - Cada item com `[!]` tem um botão **"Corrigir"**, que abre dentro do próprio item um formulário com os campos do cadastro manual, já preenchido com o que a IA leu (o texto original da data ou do peso não reconhecido aparece como dica do campo). Item sem `[!]` tem o lápis discreto "Editar", com o mesmo formulário. **Confirmar só libera quando todos os itens com `[!]` forem corrigidos ou descartados.**
   - **Nomes e textos lidos pela IA são mostrados sempre como texto**, nunca como HTML, markdown ou link (nada de `dangerouslySetInnerHTML`, renderizador de markdown ou URL transformada em link). O arquivo pode trazer qualquer texto, e ele chega à tela do jeito que foi escrito.
   - **Arquivo ao lado** (desenho da seção 7.3): no computador, o arquivo à esquerda (PDF em `<iframe>` com `title`, imagem em `<img>`) e os itens à direita; o "p.N" de cada item muda o quadro para `#page=N`; o botão "Abrir arquivo" fica sempre visível; no celular, só o botão.
   - **Regra da revisão** (pura, `src/domain/reading-review.ts`): o estado de cada item (incluído, conferido) e as marcas `[!]` refeitas a cada mudança com as funções do rascunho (`readAssessment()` e `weightsSumFlag()` em `syllabus-draft.ts`; `readSlotTimes()`, `slotTimesOf()` e `conflictFlags()` em `schedule-draft.ts`, separadas no passo 10 para não duplicar regra). No plano, aceitam "Está certo assim" só sem data, sem peso e peso não reconhecido (gravados vazios), seção 7.3. Bloqueiam: **data fora do semestre** e data não reconhecida (apagar a data no formulário a transforma em "sem data"), peso inválido (0% ou mais de 100%), tipo não informado e nome repetido na leitura (`duplicate_name`), comparado por `nameKey()`. Item com o nome de uma avaliação que a disciplina já tem ganha um `match` (`matchAssessment()`: `new`, `same`, `fill` ou `conflict`, com os campos que mudam) e, no conflito, a escolha do estudante (`resolution`), seção 7.3. Pesos são comparados com duas casas na porcentagem, a precisão com que a tela os envia. Sem disciplina escolhida, o plano não confirma. No horário, toda marca bloqueia (sem dia, sem hora, fim antes do início, conflito com outro item incluído ou com horário já cadastrado). Item desmarcado sai das contas, dos nomes repetidos e dos conflitos. A soma dos pesos diferente de 100% é aviso, não bloqueia ("Os pesos somam X%, não 100%."). Salvar uma correção conta como conferir: as marcas opcionais que sobram (sem data, sem peso) ficam aceitas, e o formulário recusa antes o que não é data ou peso válido, para um erro de digitação não virar "sem peso" aceito.
   - **Confirmar** (`confirmReading()`, `src/services/confirm-reading.ts`, chamado pela Server Function `confirmReadingAction`, `src/actions/readings.ts`): o navegador manda só os itens incluídos (plano: disciplina, regra de média e, por item, nome, tipo, data ISO ou vazia, peso em % ou vazio, página e a escolha do conflito, `resolution`; horário: a escolha de cada disciplina nova e, por item, disciplina existente ou proposta, dia, horas e local). Nada disso é confiado: cada item passa de novo por `assessmentSchema(term)` ou `slotSchema(term)` (as regras do cadastro manual, com `isRealDate()`/`toDayNumber()` e data dentro do semestre), os nomes entre si, os conflitos (`conflictFlags()`) contra todos os horários do semestre e entre os itens, e as disciplinas contra o semestre. As disciplinas novas (nome e professor) vêm do rascunho guardado, nunca do navegador; uma que o semestre ganhou nesse meio-tempo pede "Ligar a …". Qualquer problema: erro por item (ou da tela) e nada gravado. Tudo numa transação só, pelos mesmos inserts do cadastro manual (`insertAssessmentIn()` e `insertSlotIn()`, em `src/db/calendar.ts`, separados de `createAssessment()` e `createScheduleSlot()`): avaliação com o evento só quando há data, horários e depois `syncTermLessonsIn()` uma vez; avaliações, eventos e horários guardam o arquivo de origem (e a página, quando há), princípio 2. **Avaliação que a disciplina já tem** (seção 7.3): o servidor a procura pelo `nameKey()` na disciplina, dentro da transação, e refaz a comparação com a mesma `matchAssessment()`; o que o navegador achou que era não conta. Igual é ignorada; conflito sem escolha válida é recusado ("Escolha manter ou usar o do plano em NOME."); o resto passa por `updateAssessmentIn()` (`updateAssessment()` sem abrir transação), que mantém o evento junto. O arquivo e a página de origem dizem de onde veio a **data**: são regravados, na avaliação e no evento, só quando a data vem do plano; mudar só o peso ou o tipo não mexe neles. O resultado traz `count` (criadas), `updated` (atualizadas), `workloadSaved`, `courseDataSaved` (professor ou presença mínima, gravados antes da regra, que pode exigir a presença) e `ruleSaved`. A leitura vira "Concluída" na mesma transação, só se ainda estiver "Para revisar" (`closeReadingIn()`): a segunda confirmação responde `not_awaiting` e não grava nada. Depois, o horário vai para o Calendário e o plano para a Visão geral da disciplina, com um aviso curto.
   - **Regra de média no Confirmar:** o navegador manda `rule` (a regra, as ligações e `replaces`) ou `null`. As ligações citam o ID de uma avaliação da disciplina ou `new:N`, o N-ésimo item enviado; o servidor troca pelo ID recém-criado e grava com `saveGradingRuleIn()`, a mesma do editor, na mesma transação. Disciplina com regra salva e `replaces: false` (outra aba salvou antes) é recusada, sem gravar nada.
   - **Descartar leitura** (`discardReading()`, `discardReadingAction`): "Para revisar" vira "Descartada", nada é gravado e o arquivo fica; volta para onde o arquivo está.
   - Toda **disciplina nova proposta** tem um seletor **"ligar a uma disciplina existente"**, para o caso de a IA ter escrito o nome de outro jeito.
   - **Tela** (rota `/terms/[termId]/readings/[jobId]`, aberta pelo botão "Revisar" da lista de materiais; componentes em `src/components/readings/`):
     - **Cabeçalho** "Revisar leitura", com o tipo ("Plano de ensino · disciplina" ou "Horário") e o semestre com as datas. Leitura que não está "Para revisar" (na fila, lendo, falhou, confirmada, descartada, ou rascunho de outra versão, `readingDraft()`) mostra uma frase simples e "Voltar para os arquivos". Leitura de outro usuário ou de outro semestre: 404.
     - **Arquivo à esquerda** (5 de 12 colunas a partir de `lg`, fixo ao rolar) e itens à direita (7 de 12). O `<iframe>` ganha uma `key` por página, porque trocar só o `#page=N` nem sempre move o leitor de PDF. Abaixo de `lg` (celular e tablet em pé) não há quadro: o "p. N" vira link que abre o arquivo naquela página em nova aba. Imagem mostra a etiqueta "imagem" no lugar do "p. N".
     - **Barra de estado:** etiqueta "N itens para conferir" (`uncertain`) ou "Tudo conferido" (`ok`); no plano, o total por situação (seção 7.3) e "Os pesos somam X%, não 100%." neutro, com ícone, sem bloquear.
     - **Item:** caixa "incluir" (desmarcado: texto em `faded`, "Fora da confirmação.", sai das contas), conteúdo, uma linha `[!]` por motivo, fundo `highlight-soft` enquanto precisa do estudante. O formulário (um aberto por vez) tem "Salvar correção", "Está certo assim" (só quando todas as marcas são de dado opcional; nunca no horário), "Descartar item" (some da lista) e "Cancelar". Aceitar mostra "Conferido por você" (`ok`). As edições ficam só na tela até o Confirmar; recarregar a página volta ao rascunho (sair com algo mudado pergunta antes, seção 7.3).
     - **Plano:** seletor "Disciplina do plano" no topo (as marcas de disciplina do rascunho aparecem embaixo, como informação); sem disciplina, o Confirmar fica bloqueado e os itens não têm etiqueta de situação. O que o plano é para a disciplina fica em `assessment-match.tsx`. Confirmação recusada refaz a página com o que está no banco, para uma avaliação criada em outra aba aparecer como conflito.
     - **Horário:** as disciplinas novas ficam numa caixa própria acima da lista ("Disciplinas que o semestre ainda não tem"), uma vez cada, com a etiqueta azul "disciplina nova" (`source`), o professor lido e o seletor "É uma que você já tem?" ("Criar disciplina nova", padrão, ou "Ligar a …"). Os itens mostram "disciplina nova" ou "ligada a …". Um seletor por disciplina, e não por item, porque a escolha vale para todos os horários dela.
     - **Confirmar** ("Confirmar N itens" ou "Confirmar N horários"): bloqueado com `aria-disabled` (continua focável) e a frase do motivo ao lado; o erro do servidor aparece embaixo e em cada item. "Descartar leitura" pede confirmação num diálogo.
     - **Aviso de sucesso** (`ConfirmedNotice`, verde `ok`) no Calendário e na disciplina, lido de `?confirmed=schedule|syllabus&count=N` e, no plano, `&updated=M`: "N avaliações adicionadas, M atualizadas." (só o que for maior que zero) ou, se nenhuma avaliação mudou, "Leitura confirmada. Carga horária salva." (com `&workload=saved`; com `&course=saved`, "Dados da disciplina salvos."; com `&rule=saved`, também "Regra de média salva.") ou "Leitura confirmada. Nenhuma avaliação mudou."
   - **`AI_PROVIDER=fake`: só para teste manual, no computador do autor.** Liga o `DemoAiProvider` (`src/ai/demo-provider.ts`) no processador; sem a variável (ou vazia) continua o `UnconfiguredAiProvider`, e um valor desconhecido é avisado no terminal e também fica sem provedor (`aiProviderSetting()`, `src/config.ts`). Ele não usa a rede nem lê o arquivo: espera 1,5 s (para ver "Lendo"; `AI_FAKE_DELAY_MS` muda, para testar o "Cancelar leitura") e devolve sempre a mesma leitura inventada, no formato real, que passa pelas mesmas conferências do Zod e da normalização. Plano: P1 e P2 com datas daqui a 2 e 6 semanas (`dd/mm`, como num plano), "Trabalho em grupo" sem data e com "peso 3", e "Prova substitutiva" com data 5 anos à frente (fora do semestre). Horário: dois horários da primeira disciplina do semestre (ou "Cálculo I", se não houver), um terceiro que conflita com o de quarta, e "Física Experimental" (disciplina nova) com um horário sem dia. As datas dependem de hoje: use um semestre que contenha a data de hoje. Os testes automáticos continuam com o `FakeAiProvider`, programado em cada teste.
11. **Provedor Gemini real** atrás da interface, com `GEMINI_API_KEY` e `GEMINI_MODEL` no `.env.example`; pela Interactions API (GA), com o arquivo embutido no pedido; `maxRetries: 0` e `automatic_continuation: false` em todo pedido (seção 4), com teste que confere essas opções. Nenhum teste chama a API; teste manual com um arquivo real. O JSON Schema é conferido com uma chamada real ao Gemini (item "HTTP 400", abaixo). Também a tela de espera e o "Tentar de novo". (Feito em 20/12/2026; a chamada real é feita pelo autor, com o `npm run ai:check`.)
   - **Provedor** (`src/ai/gemini-provider.ts`): `GeminiAiProvider` recebe um cliente (`GeminiClient`, só o `interactions.create`) e o modelo; o cliente de verdade é `sdkGeminiClient()` (`src/ai/gemini-client.ts`), o único arquivo que importa o SDK. Os testes passam um cliente falso e conferem o pedido: modelo, `system_instruction`, o arquivo em base64 como `document` (PDF) ou `image`, o esquema, `store: false`, `automatic_continuation: false`, `maxRetries: 0` e o `AbortSignal`. Devolve só `output_text`; resposta bloqueada ou cortada (`status` diferente de `completed`) ou vazia devolve texto vazio, que a nossa conferência trata como resposta fora do formato.
   - **Erros** (`toAiError()`): 429 é `rate_limit`; 408 e erro sem `.status` de conexão, DNS, tempo esgotado ou cancelamento são `network`; 500 ou mais é `server`; 401 e 403 viram `AiKeyRejectedError` (`permanent`), guardado com a mensagem fixa "A chave da IA não foi aceita pelo Google."; o resto (400, 402, 404 de modelo inexistente) é `permanent`. A mensagem do erro nunca copia o texto do Google nem a chave, e o erro original não vai junto (`cause`). Para diagnóstico vão o código HTTP e o campo `detail`: a explicação do Google, até 300 caracteres e sem nada que pareça chave (`errorDetail()`). **Só o `ai:check` lê o `detail`**; o processador nunca o lê, grava nem põe no log (com teste), porque num arquivo de verdade o texto poderia citar o conteúdo.
   - **Escolha do provedor** (`chooseAiProvider()`, `src/ai/choose-provider.ts`, chamado no `instrumentation-node.ts`): `AI_PROVIDER` vazio, sem provedor; `fake`, o de demonstração; `gemini` com `GEMINI_API_KEY`, o Gemini, e o terminal diz o modelo; `gemini` sem chave, aviso no terminal e sem provedor (cadastro manual). Valor desconhecido é avisado e fica sem provedor. A chave só é lida de `process.env` no servidor (`geminiSettings()`, `src/config.ts`) e nunca vai para o log, o navegador, o banco ou o rascunho.
   - **`npm run ai:check`** (`scripts/ai-check.ts`, regra em `src/ai/ai-check.ts`): monta na memória um PDF de plano e uma imagem PNG sintéticos e faz duas chamadas reais por fluxo (ler horário com a imagem, ler plano com o PDF): uma igual à do app, com o esquema, e uma de controle, sem ele (o esquema vai como texto nas instruções). As respostas passam pela mesma conferência do Zod. Mostra quatro linhas por fluxo: o tamanho do esquema enviado (caracteres do JSON), "com esquema" e "sem esquema" (OK, ou o tipo do erro com o código HTTP e o `detail`) e "conclusão". O esquema só é dado como recusado quando o pedido com ele leva 400 e o mesmo pedido sem ele é aceito; se os dois levam 400, a causa é outra; chave recusada, limite, rede ou servidor não concluem nada. Nunca mostra a chave nem a resposta. Lê `.env.local` e depois `.env`, sem sobrescrever o que já está no ambiente; sem chave, avisa e sai com erro, sem chamar nada. Roda com o `tsx` (dependência de desenvolvimento).
   - **HTTP 400 nas primeiras chamadas reais (20/12/2026), causa confirmada: limites demais no esquema.** Com o `gemini-helium`, o mesmo pedido sem o esquema deu OK nos dois fluxos e, com ele, 400: "The specified schema produces a constraint that has too many states for serving. Typical causes of this error are schemas with lots of text (...), schemas with long array length limits (especially when nested)...". O Google transforma o esquema numa máquina de estados para obrigar a resposta a segui-lo, e cada limite multiplica os estados. Não era a chave, o `store`, o `input` nem o `anyOf` (já trocado por lista de tipos naquela chamada).
     - **O que mudou:** `responseJsonSchema()` (`src/ai/response.ts`) manda só o formato: `type`, `properties`, `required`, `items` e `enum`. Saem `maxItems`, `minLength`, `maxLength`, `minimum`, `maximum`, `default`, `additionalProperties` e qualquer outra chave: o código lista o que fica, então um limite novo no Zod nunca chega ao Gemini. Tamanho do JSON: horário de 781 para 464 caracteres, plano de 1.365 para 815.
     - **O que não mudou:** todos os campos continuam obrigatórios, e o campo que pode ser vazio vai como lista de tipos (`anyOf: [X, {type: "null"}]` vira X com `null` em `type` e, se houver, em `enum`, pelo `override` do `z.toJSONSchema`). **O Zod que confere a resposta mantém todos os limites:** 81 horários, texto longo demais ou dia 8 ainda são resposta fora do formato (com teste). As instruções em texto já dizem o dia de 1 a 7 e o tamanho dos trechos copiados.
     - **Confirmado pelo autor com o `ai:check` (20/12/2026):** o `gemini-3.8-flash` aceitou o esquema simplificado nos dois fluxos, com a resposta no formato. O `gemini-helium` aceitou o do horário; o do plano ficou sem conferir nele, por um 503. Isso confere o pedido e o formato, não a qualidade da leitura: a imagem sintética é só um fundo cinza, sem horário. A qualidade é medida no passo 13.
   - **Modelos na conferência de 20/12/2026:** o `gemini-3.8-flash` respondeu 503 (alta demanda) em todas as chamadas da primeira rodada, com e sem o esquema, enquanto o `gemini-helium` respondia; na rodada seguinte, os dois alternaram respostas e 503. É sobrecarga passageira do Google, não do pedido. O modelo padrão continua o do código até a medição do passo 13; `GEMINI_MODEL` troca sem mexer no código. No app, o 503 é `server`: conta nas 5 tentativas, com espera crescente.
   - **Tentar de novo** (`retryFailedReading()`, `src/services/retry-reading.ts`, Server Function `retryReadingAction`): numa transação `immediate`, só uma leitura "Falhou" do usuário volta para "Na fila", com as tentativas, as respostas fora do formato, a próxima tentativa e o erro zerados; depois acorda o processador (`wakeAiProcessor()`). Leitura que não falhou (segundo clique) responde `not_failed` e não muda nada; se o material já tem outra leitura aberta, o índice único parcial recusa e a resposta é `already_open`. O botão aparece na lista de materiais e na tela de espera.
   - **Depois do envio com leitura,** o diálogo leva direto para a tela da leitura (`/terms/[termId]/readings/[jobId]`, `afterUploadHref()`); "Só guardar" continua só atualizando a lista.
   - **Tela de espera** (a mesma rota da revisão; o estado escolhe o que aparece, `readingScreen()` em `src/domain/ai-reading.ts`; cartões em `src/components/readings/reading-status-card.tsx`):
     - **Na fila ou lendo:** cartão com fundo `link-soft` e borda `link-edge`, o ícone girando (parado com `prefers-reduced-motion`), "Lendo o arquivo…", o nome do arquivo, "Pode levar um pouco mais de 1 minuto." e "Você pode sair: a leitura continua em segundo plano e a etiqueta “Para revisar” aparece na lista de arquivos.", com os botões "Voltar para a disciplina" (ou "Voltar para o semestre", num arquivo sem disciplina) e "Cancelar leitura", que volta para onde o arquivo está. Atualiza a cada 3 s (`ReadingAutoRefresh`); quando a leitura termina, a revisão aparece no lugar, sem clicar.
     - **Esperando nova tentativa** (na fila, com tentativas e a próxima tentativa no futuro, `readingWait()`): ícone de relógio, "A IA está ocupada" e "Vou tentar de novo em cerca de X. Você pode sair desta tela." O título é o mesmo para limite, rede ou servidor, e o número da tentativa não aparece (decidido com o autor) (`aboutText()`: "menos de 1 minuto", "1 minuto", "N minutos", arredondado para cima).
     - **Falhou:** ícone e título em `risk`, "Não foi possível ler o arquivo", a mensagem fixa guardada, "Nada foi salvo. O arquivo continua guardado e você pode cadastrar à mão." e os botões "Cadastrar à mão", "Tentar de novo" e "Dispensar". No celular, os botões ficam um embaixo do outro, na largura toda.
     - **Para revisar:** a revisão do passo 10. **Concluída e descartada:** as frases de antes.
12. **Troca de horário a partir de uma data** (feito em 20/12/2026): as aulas até a véspera não mudam, e só as futuras são recalculadas. O caso "material sem aula" só pode acontecer quando o material tiver aula ligada (etapa 4); até lá, nada a confirmar.
   - **Regra pura** (`src/domain/replace-slot.ts`): `planSlotChange()` confere a troca e diz como ficam os dois horários. O antigo passa a valer até a véspera; o novo vale da data da troca até o fim que o antigo tinha (vazio = fim do semestre). Recusa, com a mensagem pronta: data no primeiro dia de vigência do horário (não sobra nada do antigo: é "Editar"), antes dele ou depois do fim, troca que não muda nada (dia, horas e local iguais) e conflito com outro horário da disciplina (`findSlotConflict()`, a regra do cadastro). `previewSlotChange()` acrescenta o número de aulas de cada lado, contado com `generateLessons()` e os feriados.
   - **Gravação** (`replaceSlotFrom()`, `src/db/calendar.ts`): numa transação, refaz `planSlotChange()` com o que está no banco, encerra o antigo, cria o novo e chama `syncTermLessonsIn()`. Como a comparação é por (horário, data), as aulas até a véspera mantêm o ID; as antigas depois dela saem e entram as novas. Qualquer falha desfaz tudo. **O novo horário não herda o arquivo de origem:** quem o digitou foi o estudante, e o print mostra o horário antigo (princípio 2); o antigo mantém o dele.
   - **Ação** (`replaceSlotAction`, `src/actions/calendar.ts`): `parseSlotChange()` usa o `slotSchema(term)` do cadastro manual e exige a data. Nada da pré-visualização é enviado nem confiado. Testes de ações em `tests/actions/`.
   - **Tela** (`SlotChangeDialog`, `src/components/calendar/slot-change-dialog.tsx`): botão neutro de setas entre o lápis e a lixeira; diálogo com a data (seletor limitado ao semestre), dia da semana, local, início e fim, já com os valores atuais menos a data. A caixa "O que vai acontecer" chama `previewSlotChange()` no navegador, a mesma função, sem conta duplicada: "Até 10/01: segunda, 08:00–10:00 · 21 aulas, não mudam." e "De 11/01 em diante: segunda, 10:00–12:00 · 5 aulas novas (as antigas depois dessa data saem)." Horário que já tinha fim mostra "De X até Y". Dado que falta ou nada mudado aparece neutro; problema de verdade, em terracota. Nos dois casos, "Trocar horário" fica com `aria-disabled` e a frase ao lado.
   - **No celular:** os três botões da linha do horário descem para uma linha própria (`RowActions ownLine`), e todo `FormDialog` mais alto que a tela rola por dentro.
13. **Medição e documentação:** planos e horários sintéticos (sem dados de terceiros), script com a porcentagem de datas e pesos corretos; roteiro manual de "Pronta quando" em `docs/testes.md`. (Feito em 20/12/2026; a medição com o Gemini é rodada pelo autor, porque gasta a cota.)
   - **`npm run ai:measure`** (`scripts/ai-measure.ts`, regra em `src/ai/measure.ts`): escolhe o provedor como o app (`chooseAiProvider()`, pelo `AI_PROVIDER`; sem provedor, avisa e sai com erro) e lê cada arquivo **pelo mesmo caminho do app**: as nossas instruções e o esquema (`requestSyllabus()`, `requestSchedule()`), a conferência do Zod e a normalização do rascunho (`buildSyllabusDraft()`, `buildScheduleDraft()`). Compara o rascunho com o gabarito e imprime, por arquivo, o tempo da chamada, uma linha por conferência ("certo" ou "ERRADO") e as linhas "só informação"; no fim, os totais por tipo de conferência e o tempo total. Uma chamada por arquivo, sem novas tentativas: um 429 ou um 503 aparece como arquivo que falhou (rode de novo depois, ou com `--only`). Como os arquivos são sintéticos, pode mostrar o que a IA leu e a explicação do Google num erro; nunca a chave.
   - **Arquivos** (`src/ai/measure-cases.ts`), gerados pelo código a cada execução, sem nenhum dado real (nomes "Exemplo" e "Fulano"), no semestre fixo de 03/08/2026 a 18/12/2026:
     - **Pesos aninhados** (`pesos-aninhados`): P1 e P2 de 30% e um projeto de 40% com 4 sprints, cada uma com data e peso **dentro do projeto**. Certo: três avaliações; cada sprint lida como avaliação é "item solto". O projeto pode ficar sem data ou com a da última entrega.
     - **Sem datas** (`sem-datas`): P1, P2 e lista com peso e "data a definir", com o período do semestre escrito no cabeçalho. Qualquer data no rascunho é "data inventada".
     - **Carga horária** (`carga-horaria`): "60 horas", "75%" e "15 horas" no texto da página 1, as provas na página 2. Confere o limite de faltas copiado e as páginas; desde a etapa 3, também a carga horária (60 h), que não pode ser confundida com as "4 horas" de cada aula nem com as "15 horas" do limite.
     - **Horário semanal** (`horario-semanal`, PNG): grade de segunda a sexta em letras maiúsculas sem acento, como num print do sistema da faculdade, com duas disciplinas que o semestre já tem ("Cálculo I" e "Algoritmos e Programação", ligadas por `name_key`), uma nova ("Física Experimental") e uma aula que termina às 17:20.
   - **O que é conferido:** no plano, cada avaliação do gabarito (lida, data, peso, tipo e página), itens soltos, itens a mais e os trechos copiados (regra de média e limite de faltas, com a página); no horário, cada aula (lida pela disciplina, dia e início; fim, local e ligação com a disciplina existente ou nova) e aulas a mais. A disciplina é comparada por `nameKey()`, como no app.
   - **Arquivos sintéticos sem biblioteca** (`src/ai/synthetic-files.ts`): `textPdf()` escreve um PDF de várias páginas com Helvetica e `WinAnsiEncoding` (acentos do português; caractere fora do Latin-1 é recusado) e `GrayCanvas` desenha um PNG em tons de cinza com uma fonte de pixels 5×7 própria (maiúsculas sem acento, algarismos e `: - . /`). O `ai:check` passou a usar os mesmos geradores. Os testes conferem a tabela de referências do PDF, o PNG e que cada data e peso do gabarito está escrito no arquivo.
   - **Leitura do `.env.local` e do `.env`** dos dois comandos em `scripts/load-env.ts`. No `db:migrate`, quem lê os dois arquivos é o próprio Node (`--env-file-if-exists`, no `package.json`), antes do `drizzle-kit`, que sozinho só lê o `.env`: por isso, rode sempre pelo `npm run`.
   - **Roteiro manual** da etapa 2 inteira em `docs/testes.md` ("Roteiro: a etapa 2 inteira").
14. **Correções da medição real** (feito em 20/12/2026). O autor rodou o `ai:measure` com o `gemini-3.8-flash`: data, tipo, página e texto copiado vieram certos. Três problemas, corrigidos sem mudar telas nem o esquema enviado:
   - **Sprints viraram avaliações soltas.** As instruções do plano (`syllabusInstructions()`) agora dizem que etapas, sprints, entregas parciais e partes de um mesmo trabalho não são avaliações: lista-se só o trabalho, e os pesos das etapas ficam no texto da regra de média.
   - **Peso certo marcado como "não reconhecido".** A IA devolvia "peso 30%" ou "peso 40% da média final". As instruções pedem só o valor ("30%", "0,3"; nunca calcular), e `parseWeightText()` também aceita "peso"/"peso:" antes e "da média (final)"/"da nota (final)" depois da porcentagem. Continua recusando "peso 3", "3,0 pontos", "30" solto e "10% da nota do projeto". Testes para os aceitos e os recusados.
   - **Limite diário.** O 429 dizia "limit: 20 requests per day ... retry in 11h4m11s", e a fila gastava as 5 tentativas com esperas de minutos. Agora:
     - **Só o provedor lê o texto do Google** (`isDailyQuota()` e `quotaRetryAfterMs()`, em `src/ai/gemini-provider.ts`): "per day" (também no nome da cota, "PerDay") ou espera maior que 1 hora (`DAILY_LIMIT_MIN_WAIT_MS`), lida de "retry in XhYmZs" ou de `"retryDelay": "Ns"`. Vira `AiDailyLimitError` (`permanent`), que leva só o número `retryAfterMs`; o resto do app nunca lê o texto do Google.
     - **Processador:** falha na hora, sem contar tentativa, com a mensagem fixa de `dailyLimitMessage()` (`src/domain/ai-retry.ts`): "O limite diário da IA acabou. Tente de novo mais tarde (em cerca de N h).", com as horas arredondadas para cima (11 h 4 min vira 12 h), ou sem o número quando o Google não disse a espera. Tipo guardado: `permanent` (sem migração). "Tentar de novo" continua.
     - **`ai:measure`:** ao bater no limite diário, para, diz que a cota do dia acabou e lista os casos que não rodaram, sem marcá-los como falhos. O `ai:check` chama o erro de "limite diário" e conclui "não conferido".
     - O "N h" é calculado na hora da falha: horas depois, a tela continua mostrando o mesmo número.
   - Testes com o provedor falso (`FakeAiProvider` ganhou a resposta `daily_limit`) e com o cliente falso do SDK; nenhuma chamada real.

15. **Lista de modelos do Gemini com troca automática** (feito em 20/12/2026). Sem mudar telas, sem migração; regras no item "Lista de modelos" da seção 4.
   - **Configuração:** `GEMINI_MODEL` aceita uma lista separada por vírgula (`modelList()`, `src/config.ts`); `geminiSettings()` devolve `models`. `chooseAiProvider()` diz no terminal os modelos, na ordem. O `ai:check` usa a mesma lista.
   - **Provedor** (`src/ai/gemini-provider.ts`): `GeminiAiProvider(client, models, { now })` guarda os modelos sem cota num `Map` (até quando, e se a espera foi informada pelo Google) e percorre a lista em cada chamada. O relógio é injetável, para os testes.
   - **Log:** `onAttempt` em `AiRequest`, passado por `requestSchedule()` e `requestSyllabus()`; linhas como "Processador de IA: leitura <id> (syllabus): modelo gemini-helium respondeu.".
   - **Testes** com um cliente falso do SDK e o `FakeAiProvider` (que ganhou `attempts`): troca por limite diário, troca por 503, todos sem cota (menor espera, e sem chamada enquanto durar), erros que não trocam (400, 401, 429 por minuto, 500, rede, resposta inválida), lista com um nome só, o mesmo pedido para todos os modelos, e o modelo no log, no `ai:check` e no `ai:measure`. Nenhuma chamada real.
   - **Pendências da etapa 4** (anotadas, nada implementado; seção 15, "Ideias registradas"): extração de texto do PDF no código e um provedor de texto de reserva.

**Etapa 2 fechada (20/12/2026).**
- **Critério "Pronta quando":** o autor montou um semestre real (horário e planos de ensino) com o `gemini-helium`, e só precisou corrigir detalhes na revisão.
- **Medição (`npm run ai:measure`), depois das correções do passo 14:** 68 de 68 conferências certas nos quatro casos (pesos aninhados, sem datas, carga horária e horário em imagem), **só com o `gemini-helium`**. São arquivos sintéticos, mais limpos que um plano escaneado de verdade: o número é um piso, não a qualidade real. **O `gemini-3.8-flash` ainda não foi medido de novo depois do passo 14** (a medição do passo 14 foi com ele, antes das correções).

**`instrumentation.ts`, conferido em 10/12/2026** (documentação do Next 16.5 em `node_modules/next/dist/docs` e teste num clone do projeto):

- `register()` roda uma vez por servidor, antes de aceitar pedidos, e precisa terminar: o processador é iniciado sem `await` no laço.
- O arquivo é compilado também para o runtime Edge. Por isso `src/instrumentation.ts` só faz `await import("./instrumentation-node")` quando `process.env.NEXT_RUNTIME === "nodejs"`; tudo o que usa Node (banco, arquivos) fica no outro arquivo.
- Não roda no `npm run build`. Roda uma vez no `npm start` e no `npm run dev`, e abre o banco normalmente.
- No `npm run dev`, editar páginas ou o próprio arquivo de inicialização não chama `register()` de novo: **mudou o processador, reinicie o `npm run dev`**.
- `npm run dev` e `npm start` ao mesmo tempo com a mesma `DATA_DIR` teriam dois processadores. A trava do passo 7 garante que só um pega tarefas; mesmo assim, evite rodar os dois juntos.
- O guia de segundo plano do Next recomenda o Workflow SDK. Descartado: fora da Vercel ele precisa de Postgres (o modo local guarda em arquivos e é só para desenvolvimento) e seria mais uma dependência; a tabela no SQLite basta para um usuário.

### Etapa 3 em detalhe

Primeiro vieram as regras, sem telas (passos 1 a 5 desta lista); as telas (passos 6 a 11) vieram depois, a partir de protótipos aprovados pelo autor.

1. **Banco** (feito em 21/12/2026): migração `0006_stage3_grades_attendance`, só com colunas novas, todas opcionais, menos `missed`.
   - **`courses`:** `workload_hours` (inteiro, maior que 0), `minimum_attendance` (0 a 1) e `grading_rule` (JSON; o banco só confere que é JSON, e o formato é do Zod).
   - **`assessments`:** `grade` (0 ou mais), `max_grade` (maior que 0; vazia = a escala da regra), `missed` (prova perdida, padrão não) e `parent_component_id` (removida depois, na 0008), o ID do componente da regra de que a avaliação é item (a sprint dentro do projeto). Vazio = a avaliação é um componente. É texto, sem chave estrangeira, porque os componentes ficam no JSON da regra e um grupo como "Trabalhos" não é uma avaliação: conferir o ID é do código.
   - **`lessons`:** `attendance` (`attended`, `absent`, `partial`, `no_class`; vazia = não marcada) e `absence_hours` (inteiro, 0 ou mais).
   - **SQL editado à mão:** o gerado recriava as três tabelas (seção 4, "Conferir toda migração que recria tabela"). O teste aplica a migração num banco da etapa 2 com horários, aulas, avaliações, eventos e leitura aberta, e compara todas as linhas antes e depois.
2. **Carga horária na leitura do plano** (feito em 21/12/2026), sem mudar a tela de revisão.
   - **Resposta da IA:** `workloadText` (`src/ai/syllabus.ts`), o texto como está escrito ("60 h", "60 horas-aula", "4 créditos"), ou `null`. As instruções proíbem somar, converter ou calcular pelas aulas da semana ou pelo limite de faltas. O esquema enviado ao Gemini continua só com o formato.
   - **`parseWorkloadText()`** (`src/domain/transcribed-values.ts`): aceita um número inteiro seguido de "h", "hs", "hora(s)", com ou sem "-aula", "/aula" ou "/a", e com ou sem "Carga horária (total):" antes. Hora-aula conta como hora cheia (seção 9). Recusa créditos, "60" solto, horas por semana, somas, faixas e número quebrado.
   - **Rascunho:** campo `workload` (`text`, `hours`, `page`, `flags`), com `[!]` `workload_unrecognized` quando o texto não é reconhecido; plano sem carga horária fica vazio, sem `[!]`. O campo é opcional no tipo e `DRAFT_SCHEMA_VERSION` não mudou, para as leituras que já esperam revisão continuarem abrindo.
   - **Confirmar** grava `courses.workload_hours` na mesma transação, com o valor que o estudante deixou no campo da revisão (validado de novo no servidor), na disciplina escolhida na revisão e **só se ela ainda não tiver carga horária**.
   - **`ai:measure`:** a carga horária é conferida nos três planos (60 h em `carga-horaria`; vazia nos outros dois, onde qualquer valor é inventado).
3. **Regra de média** (feito em 21/12/2026), código puro em `src/domain/grading/`: `rule.ts` (formato, Zod), `compute-grades.ts` (`computeGrades()`) e `needed-grade.ts` (`neededGrade()`). Regras na seção 9. Nada no app chama essas funções ainda: faltam as telas e a leitura do banco. A estruturação do texto da regra pela IA (seção 8) é o item 10.
4. **Regra de presença** (feito em 21/12/2026), código puro em `src/domain/attendance.ts`: `lessonHours()` (duração arredondada, no mínimo 1 h) e `attendanceSummary()` (horas que podem faltar, faltadas e restantes, faltas permitidas e restantes, situação). Também devolve a frequência que o `computeGrades()` recebe. "Faltei parte" conta no máximo as horas da aula. Regras na seção 9.
5. **Migração 0007 e ajustes do domínio** (passo 4b, 21/12/2026), com as decisões do autor, sem tela nova.
   - **Migração `0007_stage3_roles_hours`,** só com colunas novas e um índice, editada à mão pelo mesmo motivo da 0006 e testada num banco com notas e presenças. `assessments.role` (`regular`, `substitute` ou `complementary`; padrão `regular`), `assessments.rule_key` (texto, vazio permitido) e `lessons.hours_override` (inteiro maior que 0, vazio = usar `lessonHours()`). O índice único `(course_id, rule_key)` das avaliações normais impede duas avaliações no mesmo componente da regra.
   - **Domínio:** `substituteExam.onlyIfHigher`, presença mínima fora da regra, `unmarkedPastLessons` e `hours_override` (regras na seção 9).
   - **Marcas que se perderiam:** o aviso vale para trocar o horário a partir de uma data, editar o horário, criar ou editar feriado e adicionar os feriados nacionais. Dentro de `src/db/`, a gravação sem confirmação lança `MarksWouldBeLostError`, o que desfaz a transação; a ação traduz. A pergunta na tela veio no passo 5 (item abaixo).
   - **Rótulos de situação** e a frase de motivo (seção 9).
6. **Tela Notas e o que ela precisa** (passo 5, parte 1).
   - **Migração `0008_stage3_drop_parent_component`:** remove `assessments.parent_component_id`, com `ALTER TABLE ... DROP COLUMN` (o `drizzle-kit` queria recriar a tabela). Funciona porque o único `CHECK` que cita a coluna é o dela mesma. Testada num banco com notas.
   - **Dados e ações:** `findCourseGrades()` (`src/db/grades.ts`) traz avaliações, regra (salva ou padrão), presença mínima, carga horária, aulas e o texto da regra copiado do plano (da última leitura confirmada para a disciplina). A disciplina escolhida na revisão fica no rascunho da leitura (`confirmedCourseId`, gravado ao confirmar, sem coluna nova), então o texto aparece mesmo que nenhuma avaliação tenha vindo do plano. Leitura confirmada antes disso não tem o campo e continua sendo achada pelas avaliações que gerou. `toGrades()` monta a entrada do `computeGrades()`. Uma regra salva que esta versão não lê vira `savedRuleInvalid`, nunca é escondida.
   - **Gravações** (`src/actions/grades.ts`): nota (0 até a máxima da avaliação ou, sem ela, a escala da regra; vírgula ou ponto; vazio limpa), prova perdida (só prova normal; a nota que existia fica guardada e volta ao desmarcar), regra de média e carga horária com presença mínima. Cada uma confere o dono na mesma transação. (A gravação da regra virou `saveGradingRuleWithLinksAction()`, com o editor: seção 9.)
   - **Carga horária na revisão do plano:** caixa própria entre o estado e as avaliações (`WorkloadReview`, regra em `reviewWorkload()`), com o texto copiado, a página (`workloadPage`, pedida à IA desde este passo; leitura antiga não tem) e o campo em horas inteiras. Texto não reconhecido é `[!]`, conta em "N itens para conferir" e bloqueia até digitar as horas ou escolher "Deixar sem carga horária". Se a disciplina já tem carga horária, não há campo: a caixa diz que ela fica, e avisa quando é diferente da do plano.
   - **Pergunta antes de apagar marcas:** trocar, editar e **remover** horário, criar e editar feriado e feriados nacionais. Quando a ação responde `needsConfirmation`, o mesmo diálogo troca o formulário por "Apagar registros de aulas?" (título que vale para marca e para horas corrigidas), com a frase do servidor ("Esta mudança apagaria as marcas de presença de N aulas. Nada foi alterado." ou, se alguma tem horas corrigidas, "… as marcas de presença ou as horas corrigidas de N aulas. …") e os botões "Cancelar" (com o foco) e "Apagar e continuar". Confirmar manda de novo o mesmo formulário com `confirmLostMarks=true`, e o servidor confere tudo outra vez; "Cancelar" fecha o diálogo. Fica em `FormDialog` e `DeleteButton`, com as peças em `src/components/forms/lost-marks.tsx`. Sem marca nem horas corrigidas a perder, nada muda.
   - **Tela Notas** (seção 7.6): componentes em `src/components/grades/`; linhas e frases montadas por uma função pura, `buildGradesView()` (`src/domain/grading/grades-view.ts`), só com números do `computeGrades()`, que passou a devolver também a nota de cada componente (`components`) e o que falta (`pendingIds`). A frequência vem do `attendanceSummary()`. No celular, os botões do cabeçalho de toda tela descem para uma linha própria.
7. **Presença por aula** (passo 6).
   - **Ações** (`src/actions/attendance.ts`, gravação em `src/db/attendance.ts`): `setLessonMarkAction(lessonId, marca ou null, horas?)` e `setLessonHoursAction(lessonId, horas ou null)`. Zod confere os valores; o dono, a data (`localIsoDate()`, no servidor) e as horas da aula são conferidos na mesma transação que grava. Regras na seção 9. Depois, só as três abas da disciplina são refeitas (`revalidatePath` com o endereço de cada uma).
   - **Cartão "Presença"** (seção 7.6): `AttendanceCard`, `LessonItem` e `HoursForm` (`src/components/grades/`). Linhas e frases vêm de `buildAttendanceView()` (`src/domain/attendance-view.ts`, pura), só com números do `attendanceSummary()`. A marca aparece na hora (`useOptimistic`) e volta atrás, com o erro na linha, se o servidor recusar.
   - **Carga horária e presença mínima** (`AttendanceSettings`): o formulário usa a `saveAttendanceSettingsAction()` do passo 5.
8. **Abas da disciplina** (seção 7.4).
   - **Layout compartilhado e rota Presença:** o cabeçalho saiu das páginas para o `layout.tsx` da disciplina, com a barra de abas; o cartão "Presença" passou, sem mudar, da tela Notas para a rota `.../attendance`. `courseAttendance()` (`src/domain/attendance-view.ts`) junta o resumo, a visão do cartão e o que o `computeGrades()` recebe, para as páginas não repetirem a montagem. Testes das rotas em `tests/app/`.
   - **Visão geral como painel:** cartões em `src/components/courses/` (`TodayLessons`, `AverageCard`, `AttendanceOverview`, `NextAssessments`). Os botões de presença saíram do `LessonItem` para `lesson-marks.tsx` (`useLessonMark()`, `MarkButtons`, `PartialHours`), usados na aba Presença e em "Aula de hoje". `buildTodayView()` monta o cartão de hoje e tira do `unmarkedPastLessons` as aulas de hoje.
   - **Avaliações dentro da aba Notas:** a seção saiu da Visão geral e a `AssessmentList` foi removida; o lápis e a lixeira ficam em `AssessmentActions` (`src/components/grades/`). O teste `tests/app/course-grades.test.tsx` cria, edita e apaga pela página, com as ações de verdade num banco de teste.

9. **Editor da regra de média** (seções 7.6 e 9), sem migração.
   - **Substitutiva** com o modo `replaces_missed_or_lowest`.
   - **Domínio puro** (`rule-editor.ts`): estado digitado, regra, ligações e erros por campo.
   - **Gravação** da regra com as ligações numa transação só.
   - **Tela** e o botão "Editar regra" na aba Notas. Uma prova marcada como perdida que vira substitutiva volta a mostrar o campo da nota.

10. **"Propor regra com IA"** (seções 7.6, 9 e 11), sem migração.
   - **Pedido só de texto:** `AiProvider` aceita um arquivo ou um texto.
   - **Fluxo** `src/ai/grading-rule.ts`: instruções, esquema e conferência. O provedor de demonstração responde com a regra do próprio plano de demonstração.
   - **Domínio** `rule-proposal.ts`: da resposta ao estado do editor, com os "Confira" (seção 9).
   - **Ação** `proposeGradingRuleAction(courseId)` (`src/actions/rule-proposal.ts`): recebe só a disciplina, lê no banco o texto (`findCourseGrades().planRule`) e os nomes e tipos das avaliações, confere o dono e faz **uma** chamada, com limite de 60 s, sem fila, sem `ai_jobs` e sem nova tentativa. Devolve a resposta conferida pelo Zod; a conversão é no navegador, porque depende do que está na tela. Nada é gravado; o log leva só o modelo, o resultado e, numa resposta fora do formato, os campos que falharam (como no processador).
   - **O mesmo provedor das leituras** (`src/services/propose-grading-rule.ts`): o `instrumentation-node.ts` cria um provedor só, e a ação o alcança por uma função em `globalThis`, como o `wakeAiProcessor()`. A função devolve dados simples, e não o provedor: as classes de erro são compiladas nos dois pacotes, e um `instanceof` entre eles falharia. Assim a memória dos modelos sem cota vale para os dois. **Mudou isso, reinicie o `npm run dev`.**
   - **Tela:** `PlanText` (texto, botão e perguntas), `ProposalNotice` e a etiqueta "Confira" em `fields.tsx`. O aviso de privacidade do envio virou um componente comum, `AiPrivacyDialog`.
   - **Medição:** `ai:measure -- --regras`, com o gabarito em `src/ai/measure-rules.ts` (seção 11). Não foi rodada com um modelo de verdade.
   - **Aviso de privacidade:** sem o aceite, a ação responde `privacy_required`, e a tela mostra o aviso e o grava com `acceptAiPrivacyAction()` antes de pedir de novo. É raro: quem tem o texto da regra já fez uma leitura.

11. **"Simular nota"** (seções 7.6 e 9), sem migração, sem ação de servidor e sem dependência nova.
   - **Domínio** `simulation.ts`: os campos, as notas digitadas como entrada do `buildGradesView()` e a frase do resultado. O resumo passou a dizer se a média está fechada (`complete`).
   - **Tela:** `GradeSimulation` (no navegador) recebe a lista real pronta do servidor. A mesma `GradesTable` serve aos dois modos (`simulation`), e a conta virou um componente comum (`Calculation`).

12. **A leitura do plano já traz a regra de média** (seções 7.3, 9 e 11), sem migração e sem chamada extra. O formulário da regra virou `RuleFields` (`src/components/grades/rule-editor/rule-fields.tsx`), usado pelo editor e pela revisão (`ReviewRuleEditor`). Testes do caminho inteiro, com o provedor falso, em `tests/services/plan-rule.test.ts`; medição em `ai:measure -- --planos-regra` (seção 11), **não rodada com um modelo de verdade**.

**Etapa 3 fechada (23/12/2026).**
- **Critério "Pronta quando":** os testes de `tests/domain/grading/` cobrem substitutiva (os três modos), descarte, nota mínima e recuperação, e o autor aprovou a etapa.
- **O que ficou para depois:** marcar a presença na tela "Hoje", que ainda não existe (seção 15).
- **Ainda sem medição real:** a carga horária no `ai:measure` e a proposta da regra (`--regras` e `--planos-regra`) nunca foram medidas com um modelo de verdade (seção 11).

## 14. Decisões tomadas

| Decisão | Motivo |
| --- | --- |
| Um projeto TypeScript, sem backend separado | Menos coisa para manter sozinho |
| SQLite na primeira versão | Um usuário, sem servidor |
| IA trocável por interface | Camadas gratuitas mudam |
| Média calculada por código | Precisa ser exata e testável |
| Regra de média configurável (modos de substitutiva e de recuperação, descarte, pesos aninhados) | Planos reais variam: o de ES1 já não cabe no exemplo fixo |
| Faltas por hora, marcadas aula a aula; "não teve aula", feriado e aula cancelada não mudam a carga nem o limite | Um contador solto não diz em quais aulas houve falta; contar por hora acompanha aulas de durações diferentes |
| Busca textual antes de embeddings | Mais simples; só trocar com medição |
| Sem agentes autônomos | Fluxos fixos são mais previsíveis e baratos de testar |
| Código em inglês, produto em português | O código serve de portfólio; o produto é para estudantes brasileiros |
| Só PDF e imagem no início | Os demais formatos exigem conversão |
| Rodar só no notebook do autor | Grátis e sem expor dados; login e hospedagem vêm na etapa 10 |
| Até 20 MB; PDF, JPEG, PNG e WebP | Cobre slides e fotos; HEIC não abre na maioria dos navegadores |
| Material pertence ao semestre, disciplina opcional | Horário e calendário acadêmico não são de uma disciplina |
| Usuário único criado na primeira execução, via `getCurrentUser()` | Dono em todo dado sem precisar de login agora |
| Apagar disciplina solta os arquivos no semestre, em vez de apagá-los ou recusar (decidido pelo autor) | Dá para corrigir um cadastro errado sem perder nenhum arquivo |
| Não apagar semestre com disciplina ou arquivo | Evita perder arquivos antes de existir backup |
| Datas estranhas de semestre avisam, não bloqueiam (decidido pelo autor) | Cursos anuais e de férias existem; o aviso pega o ano digitado errado |
| better-sqlite3 como driver | Estável; `node:sqlite` ainda é experimental |
| npm como gerenciador de pacotes | Já vem com o Node |
| Arquivo repetido: servidor responde 409 e a tela reenvia com `allowDuplicate=true` | O servidor é quem decide; nada de hash no navegador |
| Gravar arquivo antes do banco e apagar o arquivo se o banco falhar | Não deixa sobras; coberto por teste |
| Semestres podem se sobrepor; vale o de início mais recente | Cursos de férias e calendários atípicos |
| Migrações por comando, não ao iniciar | O banco só muda quando o autor manda |
| E-mail do usuário opcional até a etapa 10 | Sem login, não há e-mail real para pedir |
| Sem `proxy.ts` sem configurar o limite de corpo | O proxy corta o corpo em 10 MB sem erro |
| `cacheComponents` desligado; dá para religar depois | Local e um usuário só: o cache não ganha nada e `<Suspense>` em toda tela é mais um conceito agora |
| `await connection()` central no acesso ao banco | Impede o build de congelar dados; rotas com dados saem como `ƒ` |
| Integridade no banco, não só no código: FK composta, `name_key` único, `CHECK` de datas | O banco recusa dado errado mesmo se o código esquecer de conferir |
| Vitest instalado já no passo 2 da etapa 1 | Os testes do banco precisavam dele |
| Arquivo gravado com `sync()` + `link()`, temporários com mais de 1 hora apagados ao iniciar | Não perder nem corromper arquivo se faltar luz ou o app cair |
| `read` devolve stream | Não carregar 20 MB na memória por download |
| Rotas de servidor conferem a origem e o `Host` do pedido | O Next não protege `route.ts` contra CSRF; só as Server Actions |
| `allowDuplicate` vai como campo do formulário, não na URL | Todos os dados do envio num lugar só |
| Zod instalado no passo 4 da etapa 1 | Validar os campos do envio |
| Material alheio responde 404, não 403 | Não revelar que o material de outro usuário existe |
| `Content-Security-Policy: sandbox` na entrega de arquivos | Arquivo enviado nunca roda como página do app |
| Campo de data próprio (`DateField`), texto `dd/mm/aaaa` com as barras automáticas, no lugar do `<input type="date">` | No navegador do autor, o campo nativo não deixava digitar dois dígitos no dia e no mês; o texto funciona igual em todo navegador e ainda oferece o calendário nativo pelo botão |
| `jsdom` e `@testing-library/react` (e `@testing-library/dom`, exigida por ela) como dependências de desenvolvimento | Testar o componente digitando e conferindo o que o formulário envia. Alternativa descartada: `react-dom/server`, que só mostra o HTML inicial e não testa digitação nem o calendário |
| `@playwright/test` como dependência de desenvolvimento, com o Chrome já instalado | O jsdom não tem layout, histórico de verdade nem servidor: um erro na página do Calendário e uma corrida no "Voltar" só apareceram no navegador. Alternativa descartada: `puppeteer-core`, que controla o Chrome mas não traz executor, esperas nem registro da falha |
| Um app por teste no navegador, em vez de um só para todos | Um teste não vê os dados do outro nem depende da ordem. Custa cerca de 1 segundo por teste |
| Vitest resolve `@/` pelo `tsconfig.json` (`resolve.tsconfigPaths`) | Testar rotas que usam os mesmos imports do app, sem plugin extra |
| `data/` exige sistema de arquivos com hard links | O `link()` é o que impede sobrescrever um arquivo; FAT/exFAT não têm |
| Ignorar o alerta do `npm audit` sobre o esbuild do drizzle-kit | Afeta só o servidor do esbuild, que o drizzle-kit não liga; é dependência de desenvolvimento; o "conserto" rebaixaria o drizzle-kit para 0.18 |
| IA em segundo plano: tabela de tarefas no SQLite (estado, tentativas, próxima tentativa). O envio só salva o arquivo e responde; um processador no servidor roda uma tarefa por vez. No erro 429, espera o tempo que a API indicar ou aumenta a espera, com teto. Depois de 5 tentativas, abre o cadastro manual. Tarefas "rodando" voltam para "pendente" ao iniciar o app | Não perde trabalho se o app cair, respeita o limite da camada gratuita e não exige fila externa |
| Horário que muda no meio do semestre: o novo vale a partir de uma data. Aulas passadas não mudam, as futuras são recalculadas. Material nunca é apagado nem desligado da disciplina; se uma aula futura some e tinha material, o material fica "sem aula" e o app pede confirmação | Nada que o estudante enviou se perde, e a mudança só mexe no futuro |
| IA: Gemini gratuito pelo SDK oficial `@google/genai`; chave só no `.env` (`GEMINI_API_KEY`) | Lê PDF e imagem de graça; o SDK oficial resolve envio de arquivo e JSON; a interface própria permite trocar |
| A IA só lê quando o estudante escolhe "Ler horário" ou "Ler plano" | Gasta cota só no que importa; classificar todo envio é da etapa 4 |
| Do plano, a etapa 2 salva só provas e trabalhos (data e peso); regra de média e faltas ficam no rascunho como texto copiado, com a página; tópicos não são lidos agora | Cada etapa cria só as tabelas que usa. Resposta menor arrisca menos um JSON cortado. Custo: a etapa 3 faz uma chamada só de texto para estruturar a regra, e a etapa 4 lê o plano de novo |
| A IA só transcreve: data e peso vêm como estão escritos (`dateText`, `weightText`), e o código converte só o que é inequívoco | A IA não inventa ano nem converte "peso 3" em porcentagem; o que o código não entende vira `[!]` com o texto original à vista |
| Os nomes das disciplinas do semestre vão nas instruções do "Ler horário" ("se for uma destas, copie o nome exatamente"); o código continua ligando por `name_key` | Menos disciplinas novas por grafia diferente, sem confiar na IA para ligar |
| Apagar um arquivo não apaga o que foi cadastrado a partir dele (decidido pelo autor) | Uma prova com nota vale mais que o arquivo de onde veio; o que some é só a origem |
| Apagar arquivo: primeiro o banco, depois o disco | Se algo falhar no meio, sobra um arquivo sem uso, nunca um registro sem arquivo |
| Ler um arquivo já guardado cria uma leitura nova, com as mesmas conferências do envio (decidido pelo autor) | Quem só guardou o plano precisava enviá-lo de novo, e o app perguntava se era repetido |
| Toda chamada à IA tem limite de tempo (padrão 120 s, `AbortSignal`); estourou, vira erro de rede e conta como tentativa | Um pedido travado não prende o processador, que roda uma tarefa por vez |
| Feriados à mão na etapa 2; IA para o calendário acadêmico fica para depois | Menos um fluxo de IA agora |
| Feriados nacionais calculados no código (fixos por lei e móveis pela Páscoa), com confirmação antes de gravar | Dispensa digitar os mesmos feriados todo semestre, sem API externa; o estudante desmarca o que não vale |
| Carnaval e Corpus Christi oferecidos desmarcados, como "ponto facultativo" | Não são feriados por lei federal, mas muitas faculdades não têm aula; o estudante decide |
| Feriado nacional numa data que já tem feriado é ignorado, qualquer que seja o nome | A aula daquele dia já saiu; dois feriados no mesmo dia só repetiriam a lista |
| Sem FullCalendar: primeiro uma lista por semana, depois a tela 7.5 com componentes próprios | Entrega o que a US03 pede sem dependência nova |
| Processador dentro do servidor do Next (`instrumentation.ts`) | Um comando só para rodar o app |
| Tentativas: 429, rede ou servidor contam nas 5, espera crescente até 15 min; resposta inválida tem uma nova tentativa e vai para o cadastro manual | Respeita o limite gratuito sem esconder resposta ruim |
| Sem biblioteca de PDF na etapa 2: página citada só como referência; `[!]` marca página ausente | Conferir a página depende da extração de texto (etapa 4 ou 6) |
| Aviso de privacidade na primeira vez e linha fixa "o arquivo vai para o Google"; o autor recorta a matrícula dos prints | Os termos gratuitos permitem uso do conteúdo e leitura humana |
| Datas sem hora calculadas como contagem de dias, com números inteiros, sem `Date` (`src/domain/calendar-date.ts`) | Um `Date` sempre tem hora e fuso: no Brasil, `new Date("2026-08-03")` cai às 21h do dia 2, e a aula apareceria um dia antes |
| Novas tentativas só pela fila: o SDK roda sem repetir (`maxRetries: 0` e `automatic_continuation: false` na Interactions API) | Senão um 429 viraria várias chamadas e gastaria a cota sem controle |
| Leitura com IA só até 14 MB, arquivo embutido no pedido; sem Files API na etapa 2 | 14 MB em base64 cabem no limite de 20 MB do pedido; a Files API é mais um passo (envio, espera do `ACTIVE`, limpeza) que ainda não faz falta |
| Interactions API, não `generateContent` | Estável (GA) desde junho de 2026 e indicada para código novo; o `generateContent` virou legado |
| SDK oficial `@google/genai` (passo 11), não `fetch` direto na API | O SDK monta o pedido da Interactions API e traduz os erros com `.status`; `fetch` dispensaria a dependência, mas seria mais código nosso para acompanhar mudanças da API. O SDK fica num arquivo só (`gemini-client.ts`) |
| `store: false` em todo pedido ao Gemini | Na camada gratuita o Google guardaria a conversa por 1 dia; o app não usa a conversa guardada, e o arquivo do estudante fica menos tempo lá |
| Chave recusada (401, 403) com a mensagem fixa "A chave da IA não foi aceita pelo Google."; nenhuma mensagem do provedor é guardada ou mostrada no app (só o `ai:check`, com arquivos sintéticos, mostra o `detail`) | Diz ao estudante o que fazer sem arriscar copiar a chave ou o conteúdo do arquivo |
| `npm run ai:check` com arquivos sintéticos montados na memória, rodado só à mão | Confere chave, modelo e esquema de verdade sem enviar dados reais e sem testes automáticos gastarem cota |
| `ai:measure` com arquivos sintéticos gerados pelo código, e o gabarito no mesmo arquivo | Nenhum dado real no repositório nem enviado ao Google; mudar um arquivo obriga a olhar o gabarito ao lado. Custo: os arquivos são mais limpos que um plano escaneado de verdade, então a medição é um piso, não a qualidade real |
| `ai:measure` lê pelo mesmo caminho do app (instruções, esquema, Zod, normalização) | Mede o que o estudante veria na revisão, não uma chamada diferente |
| Fonte de pixels própria para a imagem do horário, em vez de desenhar texto com o `sharp` | O `sharp` só chega como dependência do Next e precisaria das fontes do sistema; a fonte própria dá a mesma imagem em qualquer computador |
| `ai:check` com chamada de controle sem o esquema | Um 400 sozinho não diz se a culpa é do esquema ou do resto do pedido. Custo: quatro chamadas da cota em vez de duas |
| Campo que pode ser vazio enviado como lista de tipos (`["string", "null"]`), não `nullable` nem `anyOf` | É a única forma que a documentação do Gemini descreve |
| Esquema enviado ao Gemini só com o formato; os limites ficam no Zod, depois da resposta | Com os limites o Google recusa o esquema ("too many states"); conferir depois dá a mesma garantia. Custo: uma resposta que passe do limite só é recusada depois de gastar a chamada |
| `tsx` como dependência de desenvolvimento, para rodar o `ai:check` | Roda TypeScript com os mesmos imports do app; alternativa: compilar antes com `tsc`, mais um passo e uma pasta de saída |
| Depois de enviar com leitura, abrir a tela da leitura, que espera e vira a revisão sozinha | O estudante vê o que acontece sem procurar a etiqueta na lista, e pode sair a qualquer hora |
| "Tentar de novo" zera as tentativas | É um pedido novo do estudante; com as tentativas antigas, a leitura falharia de novo na primeira queda |
| Modelo padrão `gemini-3.8-flash` em `GEMINI_MODEL` | Era o mais capaz com camada gratuita em 10/12/2026; em 20/12 já é a geração anterior (há o `gemini-helium`), mas continua estável e gratuito. Mantido por decisão do autor; trocar é só mudar o `.env`. Rever na medição do passo 13: em 20/12 ele e o `gemini-helium` deram 503 por alta demanda em parte das chamadas. Na prática, o autor usa o `gemini-helium`, o único medido depois do passo 14 (fim da etapa 2) |
| Um processador só, por trava no banco com prazo renovado | Dois servidores com o mesmo banco não rodam a mesma tarefa nem devolvem para "pendente" a do outro |
| Trava de 5 min renovada a cada volta, sem cronômetro paralelo | Uma leitura dura no máximo 120 s, então a renovação antes e depois de cada uma basta; sem timer extra, os testes controlam o tempo por completo |
| `ai_jobs.error` com tipo (`error_kind`) e mensagem fixa por tipo, até 300 caracteres | O erro do provedor ou a resposta bruta poderiam citar o conteúdo do arquivo; o tipo basta para a fila e para a tela |
| Sem provedor configurado, a leitura falha como `permanent` | O app continua utilizável (princípio 4): o estudante vai para o cadastro manual |
| Aceite do aviso de privacidade guardado no usuário (`ai_privacy_accepted_at`), não no navegador | Na etapa 10 cada colega aceita o seu; limpar o navegador não apaga o aceite |
| O servidor decide quando pedir o aviso de privacidade (409 `ai_privacy_required`), e a tela reenvia com o aceite | O mesmo caminho do arquivo repetido; o servidor nunca cria leitura sem aceite, mesmo que a tela erre |
| Leitura cancelada vira "Descartada", num clique só, e a chamada em andamento é solta (decidido pelo autor) | O arquivo fica e dá para ler de novo; esperar até 120 s por uma resposta que ninguém quer travaria a fila |
| A rota acorda o processador depois de criar a leitura | A leitura começa na hora, sem esperar a volta ociosa de 10 s |
| Lista atualizada por `router.refresh()` a cada 3 s enquanto há leitura ativa | Sem rota nova nem conexão aberta (SSE); para sozinha quando nada muda. Custo: a página inteira é refeita no servidor, que é local |
| Segundo plano da mesma disciplina não substitui nem cancela o anterior: completa a avaliação que já existe (ligada por `nameKey()`) e só troca um valor diferente se o estudante escolher (decidido pelo autor) | Um plano novo costuma trazer a data que faltava; apagar o anterior levaria as notas junto, e trocar em silêncio perderia o que o estudante digitou |
| O servidor refaz a comparação com a mesma função da tela, dentro da transação, e recusa conflito sem escolha | Entre abrir a revisão e confirmar, a avaliação pode ter mudado em outra aba; a decisão vale para o que está no banco |
| No conflito, uma escolha para o item todo, sem nada marcado antes (decidido pelo autor) | Uma pergunta por avaliação é rápida de responder; uma opção já marcada seria confirmada sem ler |
| Horário com validade (início e fim) | Permite mudar o horário a partir de uma data |
| Estado da leitura na Tarefa da IA; material só com o estado do arquivo; "descartado" é da leitura | O arquivo nunca some por causa da IA |
| `[!]` marcado pelo código | A autoavaliação da IA não é confiável |
| Leitura do horário propõe disciplinas, liga por `name_key` e o estudante confirma | Não duplica disciplinas e nada entra sem confirmação |
| Horários que conflitam (mesma disciplina, dia, horas e validades que se cruzam) são recusados no cadastro e marcados na revisão da IA; `generateLessons()` não corrige duplicatas | Apagar a repetida em silêncio esconderia um erro de cadastro; a mensagem diz qual horário conflita |
| Aulas recalculadas por comparação (horário, data), mantendo o ID das que continuam | Materiais ligados às aulas (etapa 4) não se perdem a cada recálculo |
| Peso da avaliação como fração de 0 a 1, opcional | Igual à regra de média (seção 9); vazio quando o plano não diz, porque a IA não inventa peso |
| Material sem estado; a etiqueta "Confirmado" saiu da lista | O estado é da leitura da IA (tabela `ai_jobs`); todo envio manual era "confirmado", então a etiqueta não dizia nada |
| Uma leitura aberta por material, garantida por índice único parcial | Dois cliques em "Ler plano" não gastam a cota duas vezes |
| Toda data validada por `toDayNumber()` antes de entrar no banco | O `CHECK` só confere o formato `YYYY-MM-DD` e aceitaria 31/02 |
| `term_id` com chaves compostas em horários e avaliações, como em eventos | O arquivo de origem e a disciplina ficam no mesmo semestre por garantia do banco, não só do código |
| Presença mínima tirada por código do limite de faltas já copiado, sem campo novo no esquema da IA | O esquema do plano já está perto do que o Gemini aceita (seção 11), e a conta é do código. Vale também para leituras que já esperavam revisão |
| Professor e presença mínima diferentes dos da disciplina: o estudante escolhe (decidido pelo autor) | Trocar em silêncio perderia o que ele digitou; ignorar esconderia o que o plano diz |
| Carga horária do plano só preenche campo vazio; se a disciplina já tem outra, a revisão diz que ela fica | O que o estudante digitou vale mais que a leitura, e um segundo plano não troca o valor em silêncio |
| Sem coluna de componente pai na avaliação: a `rule_key` do item basta, e a regra diz a que componente ele pertence (decidido pelo autor; a coluna `parent_component_id` saiu na migração 0008) | Duas fontes para a mesma informação acabam divergindo |
| Nota abaixo do mínimo muda a situação, não a média | A média é um fato; a reprovação é outro. O estudante vê os dois, e o motivo |
| "Quanto preciso" testa as notas com a própria `computeGrades()`, em vez de resolver a equação | Uma regra só para os dois; descarte, mínimo e substitutiva não têm fórmula simples. São no máximo 101 contas numa escala de 10 |
| Faltas permitidas pela duração mais comum das aulas, não pela média delas | Dá um número que corresponde a uma aula de verdade; as horas restantes continuam exatas ao lado |
| Substitutiva e complementar são avaliações normais com `role`, e a regra acha cada avaliação pela `rule_key` (o ID do componente ou do item), não pelo nome (decidido pelo autor) | Uma tabela só para todas as notas; renomear a avaliação não quebra a regra |
| Horas corrigidas de uma aula em `lessons.hours_override` (decidido pelo autor) | Vazio segue a duração do horário; só a exceção é gravada |
| Editor da regra numa página própria dentro da aba Notas, com o texto do plano no topo (decidido pelo autor) | A regra tem partes demais para um diálogo, e o estudante confere com o que o plano diz sem trocar de tela |
| Substitutiva com um terceiro modo: a prova perdida, senão a menor nota (decidido pelo autor) | Há planos que permitem as duas coisas, e uma prova só não cabia em nenhum dos dois modos |
| A regra guarda só IDs de folha, e a ligação fica na avaliação (`rule_key`, `role`) | Uma fonte só para a ligação; renomear ou apagar a avaliação não estraga a regra |
| Pesos que não somam 100% avisam, mas não impedem salvar | O plano pode estar incompleto; até lá, a média fica parcial |
| Substitutiva menor não derruba a nota: vale a maior, com `onlyIfHigher: false` para quem faz diferente (decidido pelo autor) | É a prática mais comum; a opção cobre a exceção |
| Presença mínima só em `courses.minimum_attendance`, entregue ao cálculo (decidido pelo autor) | Dois lugares para o mesmo número acabariam diferentes |
| "Marcar as N como Fui" vale só para aulas antes de hoje e sem marca (decidido pelo autor) | Quem quase nunca falta marca só as exceções; nada do que já foi marcado muda |
| Aula sem marca não é falta; o app conta as passadas sem marca e avisa (decidido pelo autor) | Esquecer de marcar não pode reprovar ninguém, mas o número precisa aparecer |
| Marca de presença só até hoje; limpar, em qualquer data (decidido pelo autor) | Uma falta marcada no dia errado do futuro mudaria a conta sem ninguém notar; limpar nunca inventa nada |
| Disciplina em abas, e cada aba é uma rota com um layout comum (decidido pelo autor) | Notas e presença são listas longas; numa página só, uma empurrava a outra. Com rotas, recarregar e voltar funcionam sem estado no navegador |
| Avaliações cadastradas e editadas na aba Notas, na própria linha (decidido pelo autor) | Data, peso e nota da mesma prova ficavam em duas telas; agora a média muda ao lado do que foi editado |
| Na Visão geral, presença só da aula de hoje; as anteriores são marcadas na aba Presença (decidido pelo autor) | É o que se faz todo dia, em um clique; a lista inteira ali voltaria a empurrar o resto |
| Presença em aba própria, não no fim da tela Notas (decidido pelo autor) | A lista de aulas é longa (dezenas de linhas) e ficava escondida embaixo das notas |
| Borda de controle com pelo menos 3:1 (`border-strong` `#7B8798`, degrau `control-edge` `#5B6678`) e texto secundário a 9,8:1 (`graphite-2`) (decidido pelo autor) | A borda antiga (`#E2DCD2`) tinha 1,4:1: botões e campos sumiam no branco. 3:1 é o mínimo da WCAG para a forma de um controle |
| Texto apagado por cor (`faded`), não por opacidade | Com 30% a 50% de opacidade o número do dia ficava abaixo de 4,5:1; uma cor própria tem contraste conhecido. No exemplo do campo, evita que "Sala 12" pareça já preenchido |
| Mesmo estilo de opção na presença, em Semana/Mês e no envio, no lugar do controle segmentado bege (decidido pelo autor) | As opções não escolhidas pareciam texto solto; um desenho só ensina uma vez o que é clicável e o que está escolhido |
| Marca de presença: quatro botões soltos, brancos com borda firme; a escolhida fica azul (decidido pelo autor) | Sem borda nem fundo, pareciam texto solto; azul não disputa com o amarelo do botão principal nem julga a marca como certa ou errada |
| "Dentro do limite" em cor neutra, não verde | Verde é só "confirmado" e "Aprovado" (seção 16); estar no limite certo é o normal |
| Mudar as horas de uma aula para menos que a falta parcial é recusado, não ajustado | Cortar a falta em silêncio mudaria um número que o estudante digitou |
| Mudança que apaga marcas de presença ou horas corrigidas pede confirmação, com a quantidade, em vez de recusar (decidido pelo autor) | O horário muda de verdade; recusar travaria o cadastro, e apagar calado perderia o que o estudante digitou |
| Sem regra salva, uma regra padrão em memória, com aviso (decidido pelo autor) | A média aparece desde a primeira nota, sem fingir que é a regra do plano |
| A média só fecha com os pesos somando 100% e, na regra padrão, sem avaliação sem peso (decidido pelo autor) | Com só a P1 de 30% cadastrada, o app dizia "Aprovado" ou "Reprovado por nota" no começo do semestre; o aviso da regra padrão não compensava um veredito errado |
| Pontos mostrados sobre a soma dos pesos, não sempre sobre 10 | Com pesos que somam 60%, "de 10" prometeria pontos que não existem |
| Média com 1 casa, e com 2 quando arredondar pareceria cruzar a aprovação | "6,0" ao lado de "Reprovado" pareceria erro de conta |
| Regra de média recusa campo desconhecido | Um campo escrito errado seria ignorado em silêncio, e a média sairia errada |
| Migração que recria tabela editada à mão e testada com dados | O `PRAGMA foreign_keys=OFF` gerado pelo `drizzle-kit` não vale dentro da transação do migrador |
| Remover horário, disciplina e semestre só por funções em transação, que apagam antes as aulas e soltam ou recusam com erro claro o que não pode sumir junto | As aulas são geradas e não valem sozinhas; a mensagem explica o bloqueio em vez do "FOREIGN KEY constraint failed" |
| Criar ou remover horário e feriado recalcula as aulas na mesma transação | As aulas nunca ficam diferentes dos horários e feriados |
| Datas do cadastro manual só dentro do semestre; peso digitado em % e gravado como fração | Um ano errado criaria algo que nunca aparece; porcentagem é como o plano escreve |
| Edição de horário, feriado e avaliação pelo mesmo diálogo do cadastro, com as mesmas regras (conflito, datas no semestre) e o recálculo das aulas na mesma transação | Corrigir sem remover mantém os IDs das aulas que não mudaram |
| Tipo (prova ou trabalho) guardado na avaliação, com a chave do evento incluindo o tipo | A avaliação sem data não perde o tipo, e o banco impede avaliação "prova" ligada a evento "trabalho" |
| Data fora do semestre: recusada no cadastro manual; na revisão da IA, marcada com `[!]` que bloqueia, sem "Está certo assim" | Quem digita corrige na hora; o que a IA leu nunca some em silêncio, e uma data errada nunca é gravada |
| "Está certo assim" só para sem data, sem peso e peso não reconhecido | São os únicos casos em que gravar vazio é uma resposta honesta; o resto tem um valor errado ou ambíguo que precisa do estudante |
| Calendário em semanas de segunda a domingo, com o período como título, não um número | Semana do calendário é a que o estudante vive; número não bateria com o cartão de andamento |
| Semana atual com o azul de "onde você está"; feriado em caixa tracejada, sem cor nova | Cada cor tem um significado só (seção 16) |
| Cor nova "sem aula" (ardósia) para feriados; o selo `disc-4`, que era ardósia, vira verde-azulado | O calendário precisa separar à primeira vista o dia sem aula; uma disciplina ardósia pareceria "sem aula" |
| Calendário com Semana (tabela) e Mês (grade), visão e data na URL, montagem em funções puras | Recarregar e voltar funcionam, sem estado no navegador; a regra fica testável sem tela |
| Aulas tiradas por feriado aparecem riscadas, calculadas na hora (`ghostLessons()`), não gravadas | O estudante vê o que perdeu; aula que não existe não vira linha no banco |
| Botão de remover neutro, com confirmação que diz o que sai | Terracota é só para problema que exige ação; remover é uma escolha. Só apagar marcas de presença, horas corrigidas uma avaliação (que leva a nota), um arquivo, uma disciplina ou um semestre tem o botão terracota |
| Revisão da leitura numa rota própria, com o arquivo ao lado e a correção dentro do item | O estudante confere a origem sem trocar de aba (princípio 2) e não perde de vista a lista enquanto corrige |
| Edições da revisão só na tela até o Confirmar | Nada da leitura vai ao banco antes da confirmação (princípio 1); custo: recarregar a página volta ao rascunho, depois do aviso do navegador |
| Sair com mudança não salva pergunta, sem guardar rascunho no navegador (decidido pelo autor) | Perder uma revisão inteira num toque é caro; um rascunho guardado viraria uma segunda versão para conferir |
| Um ouvinte na janela para todos os links, não um `<Link>` próprio como a documentação do Next sugere | Um link novo que esquecesse o componente perderia as mudanças calado, e o "Voltar" precisaria de ouvinte do mesmo jeito |
| Disciplina nova proposta: um seletor por disciplina, numa caixa acima dos horários | A escolha vale para todos os horários dela; um seletor por item mudaria os outros sem aviso |
| Confirmar bloqueado com `aria-disabled` e a frase do motivo, não `disabled` | Continua focável pelo teclado, e o leitor de tela lê por que não dá para confirmar |
| "Dispensar" uma leitura que falhou a marca como "Descartada", sem apagar nada | O aviso some da lista depois do cadastro manual; o arquivo e o histórico da leitura ficam |
| Troca de horário são dois horários (o antigo até a véspera, o novo a partir da data), não um histórico à parte | Reaproveita a validade, a regra de conflito e o recálculo que já existem; as aulas passadas mantêm o ID |
| O horário criado pela troca não herda o arquivo de origem | O print mostra o horário antigo; citar o arquivo errado quebraria o princípio 2 |
| Trocar no primeiro dia de vigência (ou antes) é recusado e aponta "Editar" | Não sobraria nenhum dia do horário antigo: é uma correção, não uma troca |
| O novo horário termina quando o antigo terminaria | Trocar só muda o que vem depois da data; não estende em silêncio um horário que tinha fim |
| Pré-visualização da troca feita no navegador pela mesma função pura, e tudo conferido de novo no servidor | Resposta na hora sem conta duplicada; o servidor nunca confia no que a tela mostrou |
| Toni em poses por tela, um só por tela, com `alt` vazio e sem animação | A pose reforça o estado (lendo, esperando, falhou) sem repetir o texto; dois Tonis disputariam a atenção |
| Caixa do Toni com a proporção real de cada pose (medidas passadas pelo autor), `size` = lado maior | Nada se mexe ao carregar, e o texto ao lado fica perto da figura |
| Limite diário da IA (429 "per day" ou espera de mais de 1 h) vai direto para "falhou", com as horas de espera na mensagem | Esperas de minutos só gastariam as 5 tentativas; o estudante sabe quando tentar de novo |
| `GEMINI_MODEL` aceita uma lista; o provedor troca de modelo só no limite diário e no 503, dentro da mesma chamada | A cota gratuita é por modelo: um segundo modelo dobra as leituras do dia. Trocar em outros erros esconderia problema de verdade (um 400 de esquema num modelo só) |
| Modelos sem cota lembrados só na memória do processo, até a espera que o Google deu (ou 1 hora) | Não gasta chamada num modelo que já disse que acabou, sem tabela nem migração; reiniciar só custa uma chamada por modelo |
| Qual modelo respondeu vai para o log (por `onAttempt` em cada pedido), não para o banco | Ajuda a entender a medição e as falhas; o nome não muda nada na revisão do estudante |
| Só o provedor lê o texto do erro do Google; o app recebe um tipo de erro e um número | Trocar de provedor não mexe na fila nem nas telas, e nenhum texto do provedor é guardado |
| Presença em hora de relógio, com a duração da aula arredondada para a hora inteira e editável; sem minutos por hora-aula | Simples de entender e de conferir; quem tem aula de 50 min corrige a aula à mão |
| `src/app/error.tsx` com o `tonto`, sem mostrar o erro | Em produção o Next só manda um código; o motivo fica no terminal, e a página diz isso |
| `AI_PROVIDER=fake` liga um provedor de demonstração, só para teste manual local | Dá para usar e mostrar a tela de revisão antes do provedor real, sem chave nem internet; os testes automáticos seguem com o provedor programado |
| Proposta da regra: uma tentativa só, sem fila | O estudante está na tela esperando, e cada chamada gasta a cota do dia; ele decide se tenta de novo |
| Proposta da regra só com o texto já copiado do plano e os nomes e tipos das avaliações, sem o arquivo nem as notas | Pedido menor, menos dado enviado ao Google, e a IA não precisa ler o PDF de novo. Sem os nomes, ela não sabe quais provas são "MP" |
| A proposta liga avaliação a componente só por nome idêntico | Uma ligação errada mudaria a média sem ninguém notar; o parecido vira "Confira" |
| Salvar com campo por conferir pergunta, não bloqueia, e diz quais avaliações ficam fora da média (decidido pelo autor) | O "Confira" pode estar certo como está; o que não pode é uma prova sumir da média sem ninguém notar |
| A proposta preenche o editor e nunca é gravada sozinha | Princípio 1: só "Salvar regra" grava, pela mesma ação de sempre |
| A regra vem na leitura do plano e é confirmada junto com as avaliações (decidido pelo autor) | Uma chamada só, e a IA sabe os nomes das avaliações; "MP" se liga a P1 e P2, o que o texto sozinho não permite |
| "Ajustar a regra" dentro da revisão, sobre avaliações ainda não gravadas | Confirmar antes gravaria pela metade; abrir outra página perderia o que foi mexido |
| Regra que substitui uma salva só com a caixa marcada pelo estudante, conferido de novo no servidor (decidido pelo autor) | O que ele montou vale mais que a leitura |
| Simulação de notas só na memória da tela, com a mesma conta do app (decidido pelo autor) | Uma nota inventada nunca se mistura com as reais, e o resultado é o que o app daria |
| Simulação nunca em verde, nem quando passaria (decidido pelo autor) | Verde é resultado de verdade |
| Casos de regra do `ai:measure` atrás de `--regras` | A medição normal continua gastando 4 chamadas das 20 do dia |

## 15. Em aberto

Decidir com o autor antes da etapa indicada.

| Pergunta | Etapa |
| --- | --- |
| Em qual etapa entram exportar e importar a cópia de segurança (requisito não funcional)? Já dá para apagar arquivo, disciplina e semestre vazio, sem volta: até lá, vale a cópia manual da pasta `data/` (seção 5) | a definir |

**Resolvida:** "um segundo plano da mesma disciplina substitui o anterior ou cancela?" Nenhum dos dois: atualiza só o que o estudante confirma (seção 7.3).

**Limite conhecido:** com regra salva, mudar o peso de uma avaliação (no diálogo ou ao confirmar um plano) não muda a média, porque vale o peso do componente. A revisão do plano avisa isso (seção 7.3); o diálogo da avaliação, não.

**Limite conhecido:** baixar a nota máxima da regra não confere as notas já lançadas; uma nota acima da nova escala entra na conta como está.

**Limite conhecido:** a origem (arquivo e página) é uma só por avaliação e acompanha a data; um peso trocado pelo plano não guarda de que arquivo veio.

**Limite conhecido:** a regra em partes não aparece nas leituras feitas antes de ela existir; ler o plano de novo resolve.

**Limite conhecido:** o aviso "Os pesos somam X%, não 100%." da revisão soma só os itens da leitura. Não considera as avaliações que a disciplina já tem e que o plano não cita.

**Limite conhecido:** um plano confirmado antes de o rascunho guardar a disciplina (`confirmedCourseId`) e que não gerou nenhuma avaliação continua sem mostrar o texto da regra; ler o plano de novo resolve.

**Limite conhecido:** a proposta da regra usa só o texto copiado do plano (até 1.500 caracteres), não o arquivo. O que a leitura do plano não copiou, ela não vê.

**Limite conhecido:** o Next roda uma Server Function por vez em cada aba; salvar a regra enquanto a IA ainda responde espera a resposta (até 60 s).

### Ideias registradas

Ideias do autor para etapas futuras, **sem nada implementado**. Detalhar com ele no começo da etapa.

| Ideia | Etapa |
| --- | --- |
| **Presença por aula**, já decidida: regras em "Presença" (seção 9) | 3 |
| **Notas por avaliação e média**, como já previsto (US06 e US07) | 3 |
| **Tela "Hoje":** botões rápidos para marcar a presença das aulas do dia e a lista de "aulas sem marcar" | com a tela "Hoje" (seção 16), ainda sem etapa definida |
| **Tópicos do plano de ensino** (a estrutura da matéria) e **mapa mental**, como já previsto | 4 e 5 |
| **Extração de texto do PDF no código** (sem IA), para ler o conteúdo dos materiais e conferir as páginas citadas | 4 |
| **Provedor de texto de reserva** (Groq ou Mistral, pela interface compatível com a da OpenAI), para quando o Gemini estiver sem cota: recebe o texto extraído, não o arquivo. **Só para arquivos de conteúdo, nunca para a imagem do horário** (sem texto para extrair). Exige dizer a dependência e a privacidade de cada provedor antes | 4 |
| **Lembretes e notificações no celular** ("teve aula hoje?"): só depois dos lembretes (etapa 8) ou da hospedagem (etapa 10). Hoje o app só roda em `127.0.0.1`, e o celular não o alcança | 8 ou 10 |

## 16. Identidade visual e layout

Fonte dos tokens: repositório `visual-identity-guide` (`src/styles.css`), copiado só nas variáveis de cor, no `@theme inline` e nos nomes das fontes, para `src/app/globals.css`. Rotas, Vite e TanStack desse repositório não entram aqui.

### Tokens

| Token | Cor | Uso único |
| --- | --- | --- |
| `surface` | `#FFFFFF` | fundo da página e dos cartões (`background`) |
| `paper` | `#FAF8F5` | preenchimentos suaves: passar o mouse, quadrado dos ícones, trilho da barra (`muted`) |
| `graphite` | `#1E293B` | texto e **fundo do menu lateral** (`sidebar`); em nenhum outro fundo |
| `feature` | `#2563EB` (degrau `feature-edge` `#1E40AF`) | **um** cartão de destaque sólido por tela, com texto e ícone brancos (5,2:1); hoje, o andamento do semestre e a média nas abas Visão geral e Notas |
| `on-solid` | `#FFFFFF` | texto, ícones e barra sobre cor sólida (selo da disciplina, cartão `feature`); transparências com o mesmo token (`bg-on-solid/15`). Nunca `white` escrito à mão |
| `highlight` (`primary`) | `#F59E0B` | botão principal; o degrau dele é `highlight-edge` (`#C2700A`) |
| `highlight-soft` | `#FEF3C7` | fundo de "confira isto" (leitura incerta da IA, regra padrão em uso) e das situações "Em andamento" e "Em risco" |
| `risk` (`destructive`) | `#B4441F` | "Reprovado…", erro de formulário e confirmar apagar marcas |
| `ok` | `#166534` | "confirmado" e "Aprovado" |
| `link` (`ring`) | `#1D4ED8` | fontes, links, foco, "onde você está" no calendário, a opção escolhida num grupo e a simulação de notas; fundo `link-soft` (`#EAF0FD`), borda `link-edge` (`#93C5FD`) |
| `border` | `#EEE9E1` | bordas de cartões e divisórias; nunca a borda de um controle |
| `border-strong` (`input`) | `#7B8798` | borda dos controles neutros (botões e campos), 3,6:1 sobre branco e 3,4:1 sobre o papel; também a linha tracejada das caixas vazias e da área de envio |
| `control-edge` | `#5B6678` | degrau de baixo do botão neutro (`outline`), 5,8:1 sobre branco |
| `muted-foreground` (`graphite-2`) | `#334155` | texto secundário, 10,4:1 sobre branco e 9,8:1 sobre o papel |
| `faded` | `#5B6678` | texto apagado que ainda se lê: dias fora do mês ou do semestre, item desmarcado na revisão e o exemplo dentro do campo (5,8:1 sobre branco, 5,5:1 sobre o papel) |
| `disc-1` a `disc-6` | violeta, ciano, rosa, verde-azulado, ameixa, índigo (`-edge`: tom mais escuro) | selo das disciplinas, em rodízio de seis pela ordem de criação; nenhuma é verde, terracota, amarela ou ardósia, e todas passam de 5:1 com texto branco. O `disc-4` era ardósia (`#475569`) e virou verde-azulado (`#0F766E`, degrau `#115E59`, 5,5:1) quando a ardósia passou a ser "sem aula" |
| `no-class` (sem aula, ardósia) | fundo `#F1F5F9`, borda `no-class-edge` `#CBD5E1`, célula `no-class-cell` `#E2E8F0` com borda tracejada `no-class-dash` `#94A3B8`, texto `no-class-text` `#334155`, ícone `no-class-icon` `#475569` | **só** feriados e dias sem aula: a caixa de feriados do Calendário, a coluna e a célula de feriado, a aula que não acontece (riscada) e a legenda "Sem aula". Texto 8,4:1 sobre a célula |

- **Cartões com degrau:** cartões e botões com borda de 2 px e um "degrau" embaixo (borda inferior de 4 a 5 px, num tom mais escuro), que some ao apertar. Cantos de 14 px nos botões e campos e de 18 a 20 px nos cartões e diálogos. Botões e campos com 44 px de altura. Títulos e botões em Plus Jakarta Sans ExtraBold.
- Ficaram de fora do guia: as cores do Toni (`--fur*`), o `--chart-5` que as usava (agora `side-muted`) e o tema escuro (`.dark`), que era o genérico do shadcn, sem as cores da marca.

### Fontes

- **Plus Jakarta Sans** nos títulos (`font-display`, aplicada a `h1` a `h4`) e **Inter** no corpo (`font-sans`), carregadas com `next/font/google` em `src/app/layout.tsx`. O `next/font` baixa as fontes no build e as serve pelo próprio app: o navegador não chama o Google.

### Regras de cor (cada cor tem um único significado)

- **Amarelo `#F59E0B`:** o botão principal (ex.: "Enviar arquivo", "Criar", "Salvar") e, no menu grafite, a borda do item ativo ("você está aqui", 6,8:1 sobre o grafite). Nunca fundo, nunca texto sobre fundo claro. Os demais botões usam variantes neutras do shadcn (`outline`, `ghost`, `secondary`), porque `primary` é amarelo.
- **Terracota `#B4441F`:** só problema: erro de formulário e as situações "Reprovado…" e "Estourou o limite". Sempre com ícone e texto; no erro de formulário, também a borda do campo (`aria-invalid`). Nunca só a cor. Proibido em "precisa de X" e em qualquer outra coisa. É a cor `destructive` do shadcn. Exceção decidida com o autor: o botão que confirma apagar o que o estudante digitou ("Apagar e continuar" o "Remover" de uma avaliação, "Apagar arquivo", "Apagar disciplina" e "Apagar semestre", variante `destructive` do `Button`: fundo `risk-soft`, borda, degrau e texto em terracota), sempre num segundo passo. **Outra exceção decidida com o autor: "Cancelar leitura"** usa a mesma variante **sem segundo passo**, porque o arquivo fica e a leitura pode ser pedida de novo.
- **Nunca opacidade em texto que o estudante precisa ler** (`opacity-*`, `text-…/80`): ela derruba o contraste sem ninguém perceber. Para apagar, a cor `faded`, que passa de 4,5:1 em todos os fundos em que aparece. Exceção: controle desativado (`disabled:opacity-50`).
- **"Propor regra com IA"** é o único botão azul-claro (o estilo da opção escolhida, com o ícone `Sparkles`), decidido pelo autor no protótipo.
- **"Precisa de X"** é neutro, sem cor.
- **Leitura incerta da IA:** fundo `#FEF3C7`, ícone e a frase "confira isto". No editor da regra, a etiqueta "Confira" marca o campo da proposta da IA que precisa do estudante. O mesmo amarelo suave (nunca o amarelo cheio) marca "Em andamento" (ampulheta), "Em risco" (triângulo e borda `highlight-edge`) e o aviso da regra padrão, decidido com o autor na tela Notas.
- **Azul `#1D4ED8`:** fontes, links, foco e a opção escolhida num grupo de opções (fundo `link-soft`, borda, degrau e texto `link`, sempre com o ícone de "certo"). O azul `feature` (`#2563EB`) é outro token: só o cartão de destaque da tela, nunca link ou botão.
- **Etiqueta de avaliação sempre leva a sigla da disciplina** (seção 7.5): a cor nunca é o único sinal.
- **Cor da disciplina** no selo com as iniciais e, no calendário, nos blocos de aula e etiquetas de avaliação, sempre junto do selo (`CourseBadge`, iniciais por `courseInitials()` em `src/domain/course-initials.ts`). As iniciais separam disciplinas mesmo quando duas cores se parecem.
- **Barra de progresso** do semestre em branco, dentro do cartão azul de destaque; nunca amarela nem verde.
- **Ícones:** biblioteca `lucide-react` (já instalada com o shadcn). Toda seção (`SectionTitle icon`), título de cartão de formulário, botão e metadado tem ícone: seções e cartões de formulário com o ícone num quadrado `muted` de 36 px; botões e metadados com o ícone solto, ao lado do texto. Ícone nunca substitui o texto.
- **Verde `#166534`:** só "confirmado" e "Aprovado".
- **Todo controle clicável neutro tem borda firme; opção escolhida num grupo de opções fica azul** (decidido com o autor). Controle neutro: fundo branco, borda `border-strong`, degrau `control-edge` e texto grafite (`Button outline`), inclusive "Cancelar", "Editar" e "Dispensar"; nenhum aparece só como texto. Grupo de opções (marcas da presença, Semana/Mês, abas da disciplina, "Só guardar / Ler horário / Ler plano", opções do editor da regra): a escolhida com fundo `link-soft`, borda, degrau e texto `link` e o ícone `Check`; as outras, brancas. O estilo fica num lugar só, `choiceStyle()` (`src/components/forms/choice-style.ts`). Ficam sem borda própria: links azuis ("Editar horas", "Ver conta") e botões só de ícone dentro de um cartão, campo ou diálogo (lápis, setas, lixeira, calendário, fechar).
- **Simulação de notas:** azul-claro (`link-soft`) com borda `link`, tracejada no cartão do resultado; etiquetas brancas com borda e texto `link`. Durante a simulação não há o cartão azul sólido nem verde.
- **Interruptor** (`Switch`, `src/components/grades/rule-editor/fields.tsx`): 48 × 28 px com alvo de toque de 44 px, `role="switch"`; ligado com fundo `link-soft`, borda e botão `link`, à direita; desligado branco com borda firme, à esquerda. A posição diz o estado, não só a cor.
- **Etiqueta de avaliação ligada:** a `neutral` de sempre, mais alta (44 px), com o "x" para desligar.
- **Presença:** "Dentro do limite" neutro, "No limite" em amarelo suave com borda `highlight-edge`, "Falta marcar" neutro (`neutral`, sem cor de aviso, decidido com o autor), "Estourou o limite" em terracota; sempre com o texto. A barra segue a mesma cor.
- **Ardósia "sem aula":** só feriado e dia sem aula, sempre com ícone (`CalendarOff`) e texto ("Feriado: …", "sem aula"), e a célula de feriado com borda tracejada: forma, texto e cor juntos. Nenhuma disciplina usa ardósia.
- **Cores do mascote** (`#3A2013`, `#A8795D`, `#A14E1C` e vizinhas) só na ilustração do Toni, nunca em botões, textos ou fundos.
- **Sem cor escrita à mão** nas telas: só classes dos tokens e componentes do shadcn. Branco sobre cor sólida é `on-solid`. Exceção: o véu escuro atrás de diálogos e do menu no celular (`bg-black/10`), que vem do shadcn.
- **Etiquetas (`Badge`) por significado:** `ok` (confirmado, verde), `source` (fonte, azul), `uncertain` (leitura incerta, "Em andamento" e "Em risco", amarelo claro), `risk` (falhou e reprovado, terracota), `neutral` (um fato, sem nada a fazer: cinza-azulado claro com borda, feito de `border-strong` com transparência; não é a ardósia "sem aula"). A variante padrão é neutra. As variantes `link` do `Button` e do `Badge` usam o azul, não o amarelo que o shadcn traria.
- **Datas nos formulários** sempre pelo `DateField` (`src/components/forms/date-field.tsx`), nunca `<input type="date">` direto: texto `dd/mm/aaaa` (digitar `15032027` já põe as barras; colar `2027-03-15` também funciona), botão de calendário opcional (`picker`), que abre o seletor nativo limitado por `min` e `max` (início e fim do semestre). O formulário envia `AAAA-MM-DD` por um `input` escondido; texto que não é data vai como foi digitado, para o servidor responder com a mensagem em vez de jogar fora. Ao sair do campo, a mesma checagem do servidor mostra o erro na hora (`dateTextProblem`); a conversão fica em `src/lib/date-text.ts` e a validação continua em `isRealDate()`/`toDayNumber()`.
- **Erros de formulário** em terracota, com ícone, texto e borda do campo. O formulário mantém o que foi digitado quando o servidor recusa (o React 19 limpa o formulário depois da Server Action).

### Marca

- Logo: "salvaí" em caixa baixa, com o acento do "i" amarelo. Nada de selo em caixa alta, faixa "Toni avisa" no topo ou folha no acento.
- Em uso: `public/brand/logo/salvai-horizontal-escuro.svg` no topo do menu grafite (Toni com contorno marrom-escuro mais grosso e cores um pouco mais saturadas, para não parecer apagado em 47 px de altura; "salvaí" em `#F1F5F9` com o acento amarelo) e as poses do Toni em `public/brand/mascote/` (abaixo). Ícones do navegador em `src/app/` (`icon.svg`, `favicon.ico`, `apple-icon.png`), copiados do guia. Os demais arquivos do pacote da marca (logos em PNG grande, logo para fundo claro, símbolo, tamanhos de favicon) foram removidos porque nenhuma tela os usa; estão no histórico do Git e no repositório `visual-identity-guide`.
- **No `README.md`:** o banner (`docs/img/banner.png`, feito pelo autor) e as poses `estudando` e `acenando`, pelos mesmos arquivos de `public/brand/mascote/`. Renomear uma pose quebra o README.
- **Toni, poses** (`public/brand/mascote/toni-<pose>.webp`, protótipo aprovado pelo autor em 20/12/2026): WebP com fundo transparente, 800 px no lado maior, em retrato, menos `tonto`, em paisagem. Sem fundo branco e sem sombra. O antigo `toni-positivo.png` (quadrado, 640 px) saiu. Ao trocar um arquivo em desenvolvimento, apague `.next/dev/cache/images`, senão o Next continua servindo a versão antiga.
- **Componente único** `Toni` (`src/components/brand/toni.tsx`): `pose` (padrão `positivo`), `size` (lado maior, a partir de `sm`) e `phoneSize` (no celular, menor). Usa `next/image` numa caixa de tamanho fixo com a proporção real de cada pose (`toniBox()`; largura × altura dos arquivos: acenando 628×800, apontando 593×800, comemorando 676×800, correndo 576×800, estudando 756×800, formatura 553×800, ideia 585×800, jaleco 533×800, positivo 560×800, suando 579×800, tonto 800×560), então nada se mexe quando a imagem carrega. Decorativo: `alt=""`, porque a tela já diz tudo em texto. Nenhuma animação (vale também com `prefers-reduced-motion`).
- **Uma pose por tela, e nunca mais de um Toni na mesma tela.** Quando a tela já tem um Toni, os outros estados vazios dela ficam compactos, sem ele (`EmptyState compact`, `MaterialList compactEmpty`).

| Tela | Pose | Tamanho (computador / celular) |
| --- | --- | --- |
| Novo semestre, quando ainda não há nenhum ("Início") | `acenando` (com semestres já cadastrados, `positivo`) | 200 px, só a partir de `md`, como antes |
| Estado vazio de página com ação (ex.: semestre sem disciplinas) | `apontando` | 140 / 110 |
| Materiais vazios (disciplina; arquivos do semestre) | `estudando` | 140 / 110 |
| Leitura: "Lendo o arquivo…" | `jaleco` | 150 / 110 |
| Leitura: esperando nova tentativa (limite da IA, e também rede ou servidor) | `suando` | 150 / 110 |
| Leitura: "Falhou" e página de erro do app (`src/app/error.tsx`) | `tonto` | 230 / 180 de largura |
| Revisão da leitura, ao lado do título (`PageHeader before`) | `ideia` | 130 / 72 |
| Leitura confirmada: aviso verde depois do Confirmar (`ConfirmedNotice`) e leitura já concluída | `positivo` | 96 / 64 no aviso; 120 / 100 na leitura concluída |
| Semestre totalmente configurado | `comemorando` | **pendente** (abaixo) |
| Nenhuma (reservadas na etapa 3) | `correndo` e `formatura` | sem uso |

- **Pendente:** `comemorando` aparece uma vez só, quando o semestre fica totalmente configurado. Isso exige guardar que já foi mostrado (estado novo, no banco ou no navegador) e definir o que é "totalmente configurado" (disciplinas, horários, planos lidos?). A pose está pronta no componente; decidir com o autor antes de usar.
- **Pendente:** a página 404 é a padrão do Next, em inglês ("This page could not be found"). Uma `not-found.tsx` em português, com ou sem Toni, fica para quando o autor decidir a pose.

### Layout

- **Menu lateral grafite sólido** (versão C, escolhida em 10/12/2026), de cima para baixo: logo para fundo escuro; seletor "Semestre 2026/2" em cartão translúcido (a palavra "Semestre" em `sidebar-foreground`: em `sidebar-muted` dava 4,47:1 sobre o cartão); "Hoje" e "Calendário" com ícone em quadrado ("Hoje" desativado por enquanto; "Calendário" abre a lista por semana do semestre do menu); "Disciplinas · 2026/2" com ícone de livro, cada disciplina com o selo de iniciais e o nome em até duas linhas; "+ Disciplina" tracejado. Itens altos (48 px), selo de 36 px (quatro letras em 10 px). Seletor aberto com cantos de 14 px, borda de 2 px e itens de 44 px. No celular, o botão que abre o menu tem 44 px. Textos para leitor de tela em português ("Menu", "Abrir menu", "Fechar"). Texto `#F1F5F9`, secundário `#94A3B8` (`sidebar-muted`). O ativo fica numa caixa translúcida com borda amarela. O mesmo visual vale no celular, onde o menu abre por cima.
- **Teclado, voz e leitor de tela:**
  - O menu é uma região de navegação ("Menu"), e o item da página atual tem `aria-current`.
  - "Pular para o conteúdo" (`SkipLink`, `src/components/layout/skip-link.tsx`) é a primeira parada do Tab em toda tela com menu. Só aparece com o foco do teclado e leva o foco para o `<main>`, sem mexer no histórico.
  - **O nome acessível de um botão começa pelo texto que aparece nele** (quem comanda por voz fala o que lê) e, numa lista, diz qual é o item: "Fui, 12/11, quinta", "Editar P1", "Remover horário de segunda, 08:00–10:00". Botão só de ícone usa o mesmo nome na dica (`title`).
- **Cabeçalho** de cada tela sem barra: título grande (30 px), descrição e, à direita, "Editar semestre" ou "Editar disciplina" e o botão amarelo "Enviar arquivo". Conteúdo com largura máxima de 1152 px.
- **Semestre:** cartão azul sólido de andamento (ícone de capelo, "Semana 19 de 20", dias que faltam com "Reta final!" nas duas últimas semanas, barra branca com bandeira; regra em `src/domain/term-progress.ts`), grade de cartões de disciplina (selo, nome, professor, número de arquivos) terminando num cartão tracejado "Nova disciplina", e os arquivos do semestre.
- **Disciplina:** selo grande ao lado do título. A Visão geral começa pelos cartões do painel, brancos com degrau e só o da média em azul (seção 7.4), e segue com as seções Horário e Materiais, uma embaixo da outra, com a contagem e, no Horário, o botão neutro de adicionar à direita do título (`SectionTitle action`). A aba Notas usa o mesmo desenho em "Avaliações". As notas e a presença têm abas próprias (barra logo abaixo do cabeçalho).
- **Lista de materiais:** cada linha inteira abre o arquivo em nova aba; ícone em quadrado, nome, tipo, tamanho e data. A etiqueta mostra o estado da última leitura da IA (passo 9 da etapa 2); no celular, ela mostra só o ícone, e o texto fica para o leitor de tela. Leitura que falhou ganha, embaixo da linha, a mensagem e o botão "Cadastrar à mão". Arquivo sem leitura aberta ganha "Ler plano" e "Ler horário", e todo arquivo tem o menu "⋯" no fim da linha (passo 9 da etapa 2).
- **Lista vazia:** Toni, título curto e o que fazer, em caixa tracejada (`EmptyState`), na pose do assunto (`apontando` ou `estudando`, tabela acima). Nas seções menores (Horário, Avaliações, Feriados), a versão compacta, sem o Toni (`EmptyState compact`; as duas versões também aceitam o botão da ação, como link ou como diálogo), e também onde a tela já mostra outro Toni.
- **Listas simples** (horários, avaliações, feriados): `ItemList` e `ItemRow` (`src/components/layout/item-list.tsx`), no mesmo cartão com degrau da lista de materiais: ícone em quadrado, título, uma linha de detalhes e o botão de remover (lixeira neutra, 44 px, com confirmação).
- **Envio:** área tracejada de arrastar e soltar (ou clicar); depois de escolher, mostra nome e tamanho do arquivo, com botão para trocar.
- **Calendário:** no topo, a caixa "Feriados e dias sem aula" (fundo `no-class`, borda `no-class-edge`, quadrado do ícone `no-class-icon` com ícone `on-solid`, etiquetas brancas). Abaixo, as opções Semana/Mês (`choiceStyle()`), anterior/próximo/Hoje e o período. **Semana:** `<table>` com cabeçalhos dos dias em cartão `muted` (hoje com borda `link` e degrau; feriado em `no-class-cell` tracejado `no-class-dash`); aula em bloco claro da cor da disciplina (`courseTone()`: fundo a 10%, borda a 35%, degrau na cor, texto no tom `-edge`), selo `xs` de 20 px; aula riscada em `no-class-cell` tracejado com texto `no-class-text`; prova ou trabalho com o selo da disciplina, fundo a 10%, borda inteira de 2 px na cor da disciplina, degrau de 3 px e texto no tom `-edge` (`courseTag()`). **Mês:** a mesma etiqueta, menor; dias em cartões brancos (feriado em `no-class-cell` tracejado; hoje com borda `link` e degrau), fora do mês ou do semestre com fundo `muted` e o texto em `faded`, sem opacidade. Legenda no rodapé, acima de uma borda. Detalhes na seção 7.5.
- **Tela "Hoje" (etapa futura):** com cartões com degrau, com o cartão da próxima prova, a trilha de lições e uma coluna à direita. Não existe ainda, porque depende de calendário, avaliações e tópicos; até lá, o item do menu fica desativado. Ideia registrada: marcar ali a presença das aulas do dia (seção 15).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
