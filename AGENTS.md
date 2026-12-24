# AGENTS.md: Salvaí

Instruções para quem (pessoa ou agente de IA) for desenvolver este repositório. Este arquivo diz como trabalhar e onde está cada coisa; com os documentos da tabela "Quando ler cada documento", é a fonte da verdade do projeto.

**Estado atual:** etapas 1 a 3 prontas e aprovadas pelo autor. Etapa 1 (base): semestres, disciplinas e envio de arquivos. Etapa 2 (calendário), em 20/12/2026: leitura do horário e do plano com revisão, e o calendário (resultado no fim da etapa 2, seção 13). Etapa 3 (notas e presença), aprovada em 23/12/2026: abas da disciplina, notas, média e "quanto preciso", editor da regra de média, "Propor regra com IA", "Simular nota" e presença aula a aula (fim da etapa 3, seção 13). A etapa 4 (tópicos e história da matéria) não começou: tópicos, mapa mental, chat, listas, história e a tela "Hoje" ainda não existem no app.

## Quando ler cada documento

As seções têm os mesmos números de quando tudo ficava neste arquivo: "seção 9" é a mesma em qualquer documento ou comentário do código.

| Documento | O que tem | Quando ler |
| --- | --- | --- |
| Este arquivo | seções 1 (como trabalhar) e 6 (código e comandos), princípios | sempre |
| [docs/especificacao.md](docs/especificacao.md) | seções 2 a 5, 7 a 13, 15 e 16: a regra atual | antes de mudar qualquer comportamento, só a seção do assunto |
| · seções 2, 3, 13 e 15 | produto, histórias, etapas, o que está em aberto | ao planejar ou começar uma etapa |
| · seção 4 | stack, convenções do banco, provedor de IA e privacidade | ao mexer em banco, migração, dependência ou Gemini |
| · seção 5 | onde roda e cuidados | ao mexer em rede, servidor ou na pasta `data/` |
| · seções 7 e 16 | telas; cores, fontes, marca e layout | ao criar ou mudar uma tela |
| · seções 8 e 10 | modelo de dados, cadastro, arquivos; diagramas UML | ao mexer em tabela, gravação ou envio |
| · seção 9 | regra de média e presença | ao mexer em nota, média ou falta |
| · seções 11 e 12 | fluxos da IA, fila, medição; memória e RAG | ao mexer em leitura, proposta, `ai:check` ou `ai:measure` |
| [docs/decisoes.md](docs/decisoes.md) | seção 14: decisões e motivos | antes de propor outro caminho; ao tomar uma decisão |
| [docs/historico.md](docs/historico.md) | seção 13 em detalhe: o que cada passo fez, migrações, medições | para saber por que algo ficou assim; ao fechar um passo |
| [docs/testes.md](docs/testes.md) | roteiros à mão, `ai:check`, `ai:measure` | ao testar à mão |

"Passo N da etapa M" é um item de `docs/historico.md`. A regra que ele criou está na especificação, e é ela que vale.

## 1. Como trabalhar neste repositório

- Antes de codar, aponte falhas ou ambiguidades na especificação. A seção 15 lista as já conhecidas.
- Faça uma etapa por vez (seção 13) e espere a aprovação do autor antes da próxima.
- Explique cada decisão e conceito novo de forma simples. O autor ainda vai aprender esta stack e precisa saber defender o projeto em entrevista.
- Confira a documentação atual de cada biblioteca antes de usar. Não confie na memória sobre versões e APIs.
- Dê feedback direto e crítico.
- **Commits e pull requests nunca têm IA como autora ou coautora.** Sem linha `Co-Authored-By` e sem assinatura de ferramenta.
- Mudou comportamento, modelo de dados ou decisão: atualize o documento certo (tabela acima) no mesmo commit.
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

**Idioma:** interface, documentação, mensagens de commit e textos gerados pela IA em português do Brasil. **Código em inglês** (nomes de arquivos, variáveis, funções, tabelas, chaves de JSON e comentários).

### Princípios (não negociáveis)

1. Nada que a IA extraiu é salvo sem confirmação.
2. Toda data e regra mostra de qual arquivo veio e pode ser editada.
3. Contas de média são feitas por código, nunca pela IA.
4. O aplicativo continua utilizável quando a IA falha: tudo tem cadastro manual.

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
docs/             especificação, decisões e histórico (tabela "Quando ler cada documento")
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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
