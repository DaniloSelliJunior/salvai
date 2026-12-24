# Histórico do Salvaí

O que foi feito em cada passo das etapas, com datas, migrações e medições. É registro: a regra que vale está na [especificação](especificacao.md), e cada passo aponta a seção dela. "Seção N" segue a numeração comum aos documentos ([AGENTS.md](../AGENTS.md)).

## 13. Etapas em detalhe

### Etapa 1 em detalhe

1. **Esqueleto:** `create-next-app` (TypeScript, Tailwind, App Router, `src/`) e `shadcn init`. Scripts `dev` e `start` com `-H 127.0.0.1`. `.env.example` com `DATA_DIR` e `MAX_UPLOAD_MB`.
2. **Banco:** tabelas `users`, `terms`, `courses` e `materials`, seguindo as convenções da seção 4. Criação do usuário único (e-mail vazio). Scripts `db:generate` e `db:migrate`.
3. **Armazenamento:**
   - Regra atual: [especificação](especificacao.md), seção 8.5.
4. **Envio:** O material entrava direto como confirmado; desde a etapa 2 ele não tem estado (só registra o arquivo).
   - Regra atual: [especificação](especificacao.md), seção 8.5.
5. **Visualização:**
   - Regra atual: [especificação](especificacao.md), seção 8.5.
6. **Telas:** menu lateral (seletor de semestre, disciplinas, "+ Disciplina"), novo semestre (nome, início e fim), nova disciplina (nome, professor opcional), renomear semestre e disciplina, e página da disciplina com os materiais (lista, envio com a pergunta de arquivo repetido, abrir). Visual refeito depois, com cartões com degrau (seção 16).
7. **Testes (Vitest):** assinatura e tamanho do arquivo, validação Zod de semestre e disciplina, armazenamento em pasta temporária, escolha do semestre atual (com sobreposição), e falha simulada no banco durante o envio conferindo que o arquivo foi apagado.
8. **Documentação:** comandos na seção 6 e, em `docs/testes.md`, o roteiro manual do critério "Pronta quando" (enviar, reiniciar, abrir).

### Etapa 2 em detalhe

Cada passo termina em algo testável. O autor aprova um passo antes do próximo.

1. **Documentação** do Gemini e do `instrumentation.ts` (feito em 10/12/2026; resultado na seção 4 e abaixo).
2. **Regra pura `generateLessons()`** (feito em 10/12/2026): horários com validade, período do semestre e feriados → aulas. Testes: semestre que começa e termina no meio da semana, aula no primeiro e no último dia, feriado, troca de horário a partir de uma data (sem aula repetida no dia da troca), validade além do semestre, duas aulas da mesma disciplina no mesmo dia, disciplina sem horário e datas iguais em qualquer fuso do computador.
3. **Banco** (feito em 13/12/2026): `schedule_slots` (com validade), `lessons`, `events` (prova, trabalho, feriado, outro), `assessments` (nome e peso, ligados ao evento; notas ficam para a etapa 3) e `ai_jobs`. Migração `0001_stage2_calendar_tables`, consulta `syncTermLessons()` (`src/db/lessons.ts`) e testes de integridade.
   - **Material sem estado:** a coluna `review_status` saiu, e com ela a etiqueta "Confirmado" da lista de materiais (todo envio era "confirmado"). A etiqueta voltou no passo 9, com o estado da leitura da IA.
   - A trava do processador (passo 7) ganha sua tabela no próprio passo 7, porque só ele a usa (migração 0004).
   - Regra atual: [especificação](especificacao.md), seção 8.1.
4. **Cadastro manual** (feito em 13/12/2026): horário por disciplina, provas e trabalhos (data e peso), feriados; as aulas são geradas sozinhas. Recusa horários que conflitam (seção 8), com mensagem dizendo qual horário conflita; a regra de conflito é pura, em `src/domain/`, e serve também ao passo 10. Pronto quando um semestre é montado sem IA (princípio 4).
   - **Antes, migração `0002_stage2_same_term_sources`:** `term_id` e chaves compostas em `schedule_slots` e `assessments` (seção 4), com as aulas copiadas e recriadas com os mesmos IDs, porque a tabela de horários precisou ser recriada.
   - **Telas:** na disciplina, as seções Horário (com o número de aulas geradas por horário) e Avaliações (com a soma dos pesos, em texto neutro), antes de Materiais; no semestre, a seção Feriados (desde a revisão do passo 5, no topo da tela Calendário). (Desde as abas, etapa 3, as Avaliações ficam na aba Notas.)
   - **Migração `0003_stage2_assessment_kind`:** coluna `kind` em `assessments`, preenchida pelo tipo do evento ligado; avaliação sem data vira `exam`, porque o tipo dela não tinha sido gravado (dá para corrigir na edição). SQL editado à mão, como a 0002, com teste de migração com dados.
   - Regra atual: [especificação](especificacao.md), seções 8, 8.2 e 4.
5. **Lista por semana** (feito em 13/12/2026): aulas, provas e trabalhos do semestre agrupados por semana, com feriados. O item "Calendário" do menu passa a abrir essa lista.
   - **Feriados no topo** (depois da revisão do passo 5): a seção Feriados saiu da página do semestre e fica acima das semanas, com os mesmos diálogos (adicionar, editar, remover, feriados nacionais).
   - **Tela nova** (depois da revisão do passo 7): tabela da semana, grade do mês e caixa de feriados, seção 7.5.
   - Regra atual: [especificação](especificacao.md), seções 7.5 e 7.5.1.
6. **Interface `AiProvider` e provedor falso** (feito em 13/12/2026); esquemas Zod do horário e do plano; normalização em código (datas em ISO, ligação de disciplinas por `name_key`, marcas `[!]`; data fora do semestre ganha `[!]` e continua no rascunho, seção 7.3). Testes: campo ausente volta vazio, JSON inválido, texto malicioso dentro do arquivo tratado como conteúdo, pesos que não somam 100%.
   - Regra atual: [especificação](especificacao.md), seções 11.1 e 11.2.
7. **Tabela de tarefas e processador** (feito em 13/12/2026): Teste com dois processadores; Testes com relógio e provedor falsos.
   - **Migração `0004_stage2_ai_processor`** (tabelas e colunas na seção 8.1): A tabela `ai_jobs` é recriada: SQL editado à mão (o `drizzle-kit` lia um `error_kind` que a tabela antiga não tem), com teste de migração com dados. Um erro antigo sem tipo vira `permanent` e é cortado em 300 caracteres (nenhum código gravava erro antes).
   - Regra atual: [especificação](especificacao.md), seções 11, 11.3 e 10.
8. **Teste da pré-visualização:** PDF e imagem dentro da página com `Content-Security-Policy: sandbox`, no Chrome e no Firefox. Decide o desenho da tela de revisão (feito em 14/12/2026; escolhido o arquivo ao lado da revisão, seção 7.3).
   - **Como foi testado:** página temporária (fora do Git) com um PDF com texto de duas páginas, um PDF escaneado (só imagem), um JPEG e um PNG, sintéticos, enviados pela rota normal e mostrados pela rota que entrega o arquivo (`/api/materials/[id]/file`, com `Content-Security-Policy: sandbox`, `Cross-Origin-Resource-Policy: same-origin` e `nosniff`), em `<iframe>`, `<object>` e `<embed>`, e `<img>` nas imagens. Chrome 159 e Firefox 162, os dois sem janela.
   - **Resultado:** nos dois navegadores, os três jeitos mostram os quatro arquivos, sem erro no console. O PDF abre no leitor do próprio navegador (o do Chrome e o pdf.js do Firefox), com barra de ferramentas. `#page=2` no fim do endereço abre direto na página 2 nos dois. Imagem em `<iframe>` aparece no tamanho natural no Chrome (com barras de rolagem) e reduzida no Firefox; `<img>`, `<object>` e `<embed>` reduzem nos dois.
   - **Limites do teste:** navegador sem janela não garante o mesmo no navegador de mesa do autor (extensões, leitor de PDF trocado nas configurações), por isso há o roteiro manual; navegador de celular costuma não mostrar PDF dentro da página.
   - **Opções descartadas:** só o botão "Abrir arquivo", sem o quadro (o aluno alternaria entre abas para conferir a origem, princípio 2); e o pdf.js dentro do app (dependência grande, e o PDF passaria a ser lido na origem do app, fora do sandbox). Entre `<iframe>`, `<object>` e `<embed>`, o `<iframe>`: aceita `title` para o leitor de tela e foi o mais previsível.
9. **Envio com leitura:** no diálogo, "Ler horário" ou "Ler plano"; aviso de privacidade na primeira vez e a linha fixa "o arquivo vai para o Google"; a lista mostra Na fila, Lendo, Falhou ou Para revisar, atualizando sozinha. Arquivo acima de 14 MB não oferece a leitura: "grande demais para leitura automática; cadastre à mão". (Feito em 14/12/2026.)
   - Conferido no Chrome sem janela: aviso na primeira leitura e não na segunda, "Falhou" cerca de 1 s depois do envio, e uma leitura "Na fila" virando "Falhou" sem recarregar a página.
   - Regra atual: [especificação](especificacao.md), seção 7.3.1.
10. **Tela de revisão:** itens editáveis, `[!]` (inclusive data fora do semestre, que aparece e não é descartada), página de referência; disciplinas novas propostas pelo horário; horários que conflitam entre si ou com os já cadastrados aparecem marcados e impedem o Confirmar até serem resolvidos; segundo plano da mesma disciplina: atualiza a avaliação que já existe só no que o estudante confirma (seção 7.3); Confirmar grava tudo numa transação; Descartar mantém o arquivo. (Feito em 20/12/2026.)
   - Regra atual: [especificação](especificacao.md), seções 7.3 e 7.3.3.
11. **Provedor Gemini real** atrás da interface, com `GEMINI_API_KEY` e `GEMINI_MODEL` no `.env.example`; pela Interactions API (GA), com o arquivo embutido no pedido; `maxRetries: 0` e `automatic_continuation: false` em todo pedido (seção 4), com teste que confere essas opções. Nenhum teste chama a API; teste manual com um arquivo real. O JSON Schema é conferido com uma chamada real ao Gemini (item "HTTP 400", abaixo). Também a tela de espera e o "Tentar de novo". (Feito em 20/12/2026; a chamada real é feita pelo autor, com o `npm run ai:check`.)
   - **HTTP 400 nas primeiras chamadas reais (20/12/2026), causa confirmada: limites demais no esquema.** Com o `gemini-helium`, o mesmo pedido sem o esquema deu OK nos dois fluxos e, com ele, 400: "The specified schema produces a constraint that has too many states for serving. Typical causes of this error are schemas with lots of text (...), schemas with long array length limits (especially when nested)...". O Google transforma o esquema numa máquina de estados para obrigar a resposta a segui-lo, e cada limite multiplica os estados. Não era a chave, o `store`, o `input` nem o `anyOf` (já trocado por lista de tipos naquela chamada).
     - **Confirmado pelo autor com o `ai:check` (20/12/2026):** o `gemini-3.8-flash` aceitou o esquema simplificado nos dois fluxos, com a resposta no formato. O `gemini-helium` aceitou o do horário; o do plano ficou sem conferir nele, por um 503. Isso confere o pedido e o formato, não a qualidade da leitura: a imagem sintética é só um fundo cinza, sem horário. A qualidade é medida no passo 13.
   - **Modelos na conferência de 20/12/2026:** o `gemini-3.8-flash` respondeu 503 (alta demanda) em todas as chamadas da primeira rodada, com e sem o esquema, enquanto o `gemini-helium` respondia; na rodada seguinte, os dois alternaram respostas e 503. É sobrecarga passageira do Google, não do pedido. O modelo padrão continua o do código até a medição do passo 13; `GEMINI_MODEL` troca sem mexer no código. No app, o 503 é `server`: conta nas 5 tentativas, com espera crescente.
   - Regra atual: [especificação](especificacao.md), seções 4, 11.4, 11.5 e 7.3.2.
12. **Troca de horário a partir de uma data** (feito em 20/12/2026): as aulas até a véspera não mudam, e só as futuras são recalculadas. O caso "material sem aula" só pode acontecer quando o material tiver aula ligada (etapa 4); até lá, nada a confirmar.
   - Regra atual: [especificação](especificacao.md), seções 8 e 8.3.
13. **Medição e documentação:** planos e horários sintéticos (sem dados de terceiros), script com a porcentagem de datas e pesos corretos; roteiro manual de "Pronta quando" em `docs/testes.md`. (Feito em 20/12/2026; a medição com o Gemini é rodada pelo autor, porque gasta a cota.)
   - **Roteiro manual** da etapa 2 inteira em `docs/testes.md` ("Roteiro: a etapa 2 inteira").
   - Regra atual: [especificação](especificacao.md), seção 11.5.
14. **Correções da medição real** (feito em 20/12/2026). O autor rodou o `ai:measure` com o `gemini-3.8-flash`: data, tipo, página e texto copiado vieram certos. Três problemas, corrigidos sem mudar telas nem o esquema enviado:
   - **Sprints viraram avaliações soltas.**
   - **Peso certo marcado como "não reconhecido".** A IA devolvia "peso 30%" ou "peso 40% da média final". Testes para os aceitos e os recusados.
   - **Limite diário.** O 429 dizia "limit: 20 requests per day ... retry in 11h4m11s", e a fila gastava as 5 tentativas com esperas de minutos. Agora:
     - O que passou a valer está na especificação, seções 11.3, 11.4 e 11.5.
   - Testes com o provedor falso (`FakeAiProvider` ganhou a resposta `daily_limit`) e com o cliente falso do SDK; nenhuma chamada real.
   - Regra atual: [especificação](especificacao.md), seções 11.1 e 11.2.

15. **Lista de modelos do Gemini com troca automática** (feito em 20/12/2026). Sem mudar telas, sem migração; regras no item "Lista de modelos" da seção 4.
   - **Testes** com um cliente falso do SDK e o `FakeAiProvider` (que ganhou `attempts`): troca por limite diário, troca por 503, todos sem cota (menor espera, e sem chamada enquanto durar), erros que não trocam (400, 401, 429 por minuto, 500, rede, resposta inválida), lista com um nome só, o mesmo pedido para todos os modelos, e o modelo no log, no `ai:check` e no `ai:measure`. Nenhuma chamada real.
   - **Pendências da etapa 4** (anotadas, nada implementado; seção 15, "Ideias registradas"): extração de texto do PDF no código e um provedor de texto de reserva.
   - Regra atual: [especificação](especificacao.md), seções 4 e 11.4.

**Etapa 2 fechada (20/12/2026).**
- **Critério "Pronta quando":** o autor montou um semestre real (horário e planos de ensino) com o `gemini-helium`, e só precisou corrigir detalhes na revisão.
- **Medição (`npm run ai:measure`), depois das correções do passo 14:** 68 de 68 conferências certas nos quatro casos (pesos aninhados, sem datas, carga horária e horário em imagem), **só com o `gemini-helium`**. São arquivos sintéticos, mais limpos que um plano escaneado de verdade: o número é um piso, não a qualidade real. **O `gemini-3.8-flash` ainda não foi medido de novo depois do passo 14** (a medição do passo 14 foi com ele, antes das correções).

### Etapa 3 em detalhe

Primeiro vieram as regras, sem telas (passos 1 a 5 desta lista); as telas (passos 6 a 11) vieram depois, a partir de protótipos aprovados pelo autor.

1. **Banco** (feito em 21/12/2026): migração `0006_stage3_grades_attendance`, só com colunas novas, todas opcionais, menos `missed`.
   - **`assessments`:** e `parent_component_id` (removida depois, na 0008), o ID do componente da regra de que a avaliação é item (a sprint dentro do projeto). Vazio = a avaliação é um componente. É texto, sem chave estrangeira, porque os componentes ficam no JSON da regra e um grupo como "Trabalhos" não é uma avaliação: conferir o ID é do código.
   - **SQL editado à mão:** o gerado recriava as três tabelas (seção 4, "Conferir toda migração que recria tabela"). O teste aplica a migração num banco da etapa 2 com horários, aulas, avaliações, eventos e leitura aberta, e compara todas as linhas antes e depois.
   - Regra atual: [especificação](especificacao.md), seção 8.1.
2. **Carga horária na leitura do plano** (feito em 21/12/2026), sem mudar a tela de revisão.
   - Regra atual: [especificação](especificacao.md), seções 7.3.3, 11.1 e 11.2.
3. **Regra de média** (feito em 21/12/2026), código puro em `src/domain/grading/`: `rule.ts` (formato, Zod), `compute-grades.ts` (`computeGrades()`) e `needed-grade.ts` (`neededGrade()`). Regras na seção 9. Nada no app chama essas funções ainda: faltam as telas e a leitura do banco. A estruturação do texto da regra pela IA (seção 8) é o item 10.
4. **Regra de presença** (feito em 21/12/2026),
   - Regra atual: [especificação](especificacao.md), seção 9.
5. **Migração 0007 e ajustes do domínio** (passo 4b, 21/12/2026), com as decisões do autor, sem tela nova.
   - **Migração `0007_stage3_roles_hours`,** só com colunas novas e um índice, editada à mão pelo mesmo motivo da 0006 e testada num banco com notas e presenças.
   - **Domínio:** `substituteExam.onlyIfHigher`, presença mínima fora da regra, `unmarkedPastLessons` e `hours_override` (regras na seção 9).
   - **Marcas que se perderiam:** A pergunta na tela veio no passo 5 (item abaixo).
   - **Rótulos de situação** e a frase de motivo (seção 9).
   - Regra atual: [especificação](especificacao.md), seções 8.1, 8.4 e 9.
6. **Tela Notas e o que ela precisa** (passo 5, parte 1).
   - **Migração `0008_stage3_drop_parent_component`:** remove `assessments.parent_component_id`, com `ALTER TABLE ... DROP COLUMN` (o `drizzle-kit` queria recriar a tabela). Funciona porque o único `CHECK` que cita a coluna é o dela mesma. Testada num banco com notas.
   - Regra atual: [especificação](especificacao.md), seções 7.3.3, 7.6, 7.6.1 e 8.4.
7. **Presença por aula** (passo 6).
   - Regra atual: [especificação](especificacao.md), seções 7.6, 7.6.1 e 9.
8. **Abas da disciplina** (seção 7.4).
   - **Layout compartilhado e rota Presença:** o cabeçalho saiu das páginas para o `layout.tsx` da disciplina, com a barra de abas; o cartão "Presença" passou, sem mudar, da tela Notas para a rota `.../attendance`. Testes das rotas em `tests/app/`.
   - **Avaliações dentro da aba Notas:** a seção saiu da Visão geral e a `AssessmentList` foi removida; O teste `tests/app/course-grades.test.tsx` cria, edita e apaga pela página, com as ações de verdade num banco de teste.
   - Regra atual: [especificação](especificacao.md), seções 7.4 e 7.6.1.

9. **Editor da regra de média** (seções 7.6 e 9), sem migração.
   - **Substitutiva** com o modo `replaces_missed_or_lowest`.
   - **Domínio puro** (`rule-editor.ts`): estado digitado, regra, ligações e erros por campo.
   - **Gravação** da regra com as ligações numa transação só.
   - **Tela** e o botão "Editar regra" na aba Notas.
   - Regra atual: [especificação](especificacao.md), seções 7.6, 7.6.1 e 9.

10. **"Propor regra com IA"** (seções 7.6, 9 e 11), sem migração.
   - **Pedido só de texto:** `AiProvider` aceita um arquivo ou um texto.
   - **Fluxo** `src/ai/grading-rule.ts`: instruções, esquema e conferência. O provedor de demonstração responde com a regra do próprio plano de demonstração.
   - **Domínio** `rule-proposal.ts`: da resposta ao estado do editor, com os "Confira" (seção 9).
   - **Medição:** `ai:measure -- --regras`, com o gabarito em `src/ai/measure-rules.ts` (seção 11). Não foi rodada com um modelo de verdade.
   - Regra atual: [especificação](especificacao.md), seções 7.6, 9, 11 e 11.6.

11. **"Simular nota"** (seções 7.6 e 9), sem migração, sem ação de servidor e sem dependência nova.
   - **Domínio** `simulation.ts`: os campos, as notas digitadas como entrada do `buildGradesView()` e a frase do resultado. O resumo passou a dizer se a média está fechada (`complete`).
   - Regra atual: [especificação](especificacao.md), seções 7.6, 7.6.1 e 9.

12. **A leitura do plano já traz a regra de média** (seções 7.3, 9 e 11), sem migração e sem chamada extra. Testes do caminho inteiro, com o provedor falso, em `tests/services/plan-rule.test.ts`; medição em `ai:measure -- --planos-regra` (seção 11), **não rodada com um modelo de verdade**.
   - Regra atual: [especificação](especificacao.md), seções 7.3, 7.6.1, 9 e 11.

**Etapa 3 fechada (23/12/2026).**
- **Critério "Pronta quando":** os testes de `tests/domain/grading/` cobrem substitutiva (os três modos), descarte, nota mínima e recuperação, e o autor aprovou a etapa.
- **O que ficou para depois:** marcar a presença na tela "Hoje", que ainda não existe (seção 15).
- **Ainda sem medição real:** a carga horária no `ai:measure` e a proposta da regra (`--regras` e `--planos-regra`) nunca foram medidas com um modelo de verdade (seção 11).
