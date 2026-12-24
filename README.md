# Salvaí

O amigo nerd que te salva antes da prova.

Salvaí é um aplicativo web de estudos: o estudante guarda os arquivos da faculdade por semestre e disciplina, e a IA lê o horário e o plano de ensino para montar o calendário e as avaliações. Nada do que a IA lê é salvo sem o estudante confirmar.

**Status:** etapas 1 a 3 de 10 prontas (base, calendário, notas e presença). A próxima é a etapa 4, com os tópicos e a história da matéria, que ainda não começou.

## O que já dá para fazer

- Criar semestres e disciplinas, enviar PDFs e imagens (até 20 MB) e abri-los depois
- Pedir à IA (Gemini) que leia o print do horário ou o plano de ensino, e revisar tudo com o arquivo ao lado antes de salvar
- Ver aulas, provas, trabalhos e feriados no calendário, por semana e por mês
- Lançar notas e ver a média, a situação e quanto falta para passar
- Montar a regra de média da disciplina (pesos, nota mínima, descarte, substitutiva e recuperação), à mão ou a partir de uma proposta da IA, que só vale depois de conferida e salva
- Simular as notas que faltam, sem salvar nada
- Marcar a presença aula a aula e ver quantas horas ainda dá para faltar

Tudo tem cadastro manual: o app funciona sem IA.

## O que ainda não existe

Previsto para as próximas etapas da primeira versão:

- Contar a história da matéria, aula a aula
- Mostrar os tópicos em um mapa mental clicável
- Tirar dúvidas citando o arquivo e a página, e resolver listas para praticar

Também não há login, exportação dos dados nem a tela "Hoje".

## Stack

TypeScript, Next.js, Tailwind CSS, shadcn/ui, SQLite com Drizzle ORM, Zod e Vitest. O provedor de IA fica atrás de uma interface própria, para poder ser trocado.

## Como rodar

O app roda só no seu computador, em http://127.0.0.1:3000. Ele não aceita conexões de outras máquinas e ainda não tem login, então não publique na internet.

Precisa de Node 22 e de uma pasta num sistema de arquivos com hard links (ext4, btrfs, XFS, APFS ou NTFS; pendrive em FAT ou exFAT não serve).

```bash
npm install                # dependências
cp .env.example .env       # configuração local (pasta dos dados, limite de envio e IA)
npm run db:migrate         # cria o banco em data/salvai.db
npm run dev                # abre em http://127.0.0.1:3000
```

Depois de um `git pull` que traga migração, rode `npm run db:migrate` de novo (o app avisa se faltar).

Para a versão otimizada: `npm run build` e depois `npm start`. Testes: `npm test` e, no navegador, `npm run test:browser` (precisa do Google Chrome; usa a IA de demonstração e um banco temporário, nunca o seu). A lista completa de comandos está na seção 6 do [AGENTS.md](AGENTS.md).

Banco e arquivos enviados ficam em `data/`, fora do Git. Copie essa pasta de vez em quando: é a sua cópia de segurança até existir a exportação pelo app. **Pare o app antes de copiar** (`Ctrl+C` no terminal onde ele roda): com o app aberto, o que foi gravado por último pode estar num arquivo à parte (`salvai.db-wal`), e a cópia pode sair incompleta. Copie a pasta inteira, não só o `salvai.db`.

## Roteiro: enviar, reiniciar, abrir

Confere o critério de pronto da etapa 1: um arquivo enviado aparece na disciplina depois de reiniciar o app.

1. Com o banco migrado, rode `npm run dev` e abra http://127.0.0.1:3000. Sem semestre, o app abre "Novo semestre".
2. Crie o semestre (ex.: nome `2026/2`, início 03/08/2026, fim 18/12/2026). A página do semestre abre.
3. No menu lateral, clique em **+ Disciplina** e crie `Cálculo I`. A disciplina aparece no menu com um selo colorido com as iniciais, e a página dela abre.
4. Clique em **Enviar arquivo**, escolha um PDF ou uma imagem (JPEG, PNG ou WebP, até 20 MB) e clique em **Enviar**. O arquivo aparece em "Materiais".
5. Envie o mesmo arquivo de novo: o app avisa que ele já foi enviado e pergunta se envia mesmo assim. Clique em **Não enviar**.
6. No terminal, pare o servidor com `Ctrl+C` e rode `npm run dev` de novo.
7. Abra http://127.0.0.1:3000: o semestre abre, com `Cálculo I` no menu. Entre na disciplina e confira que o arquivo continua lá.
8. Clique no nome do arquivo: ele abre numa aba nova, com o conteúdo original (PDF no visualizador do navegador, imagem direto).

Se algo falhar: "faltam migrações" pede `npm run db:migrate`; formato recusado significa que o arquivo não é PDF, JPEG, PNG nem WebP de verdade (o app olha os bytes, não a extensão).

## Ligar a leitura por IA (Gemini)

Sem configurar nada, o app funciona sem IA: a tela de envio avisa que a leitura está desligada, o arquivo é só guardado, e tudo pode ser cadastrado à mão. Para ligar o Gemini (camada gratuita):

1. Crie uma chave no Google AI Studio e escreva no `.env` (ou no `.env.local`): `GEMINI_API_KEY=<sua chave>`. A chave fica só nesse arquivo, que está fora do Git; o app nunca a mostra.
2. Rode `npm run ai:check`. Ele faz **quatro pedidos reais** (duas por fluxo; com uma lista de modelos, cada troca é mais uma chamada), com um PDF e uma imagem inventados na hora, e mostra quatro linhas por fluxo:
   - **tamanho do esquema:** quantos caracteres tem o formato enviado, só para comparar.
   - **com esquema:** o pedido igual ao do app. Precisa dar OK nos dois fluxos para a leitura funcionar.
   - **sem esquema:** o mesmo pedido sem o formato obrigatório da resposta. Serve só de comparação.
   - **conclusão:** se o problema é o esquema, outra parte do pedido, ou se não deu para saber (chave, limite, rede).
   - No fim de cada linha de chamada, entre colchetes, qual modelo respondeu (e quais foram tentados antes).
3. Escreva `AI_PROVIDER=gemini` no `.env` e reinicie o `npm run dev`. O terminal diz "Leitura por IA: Gemini, modelo …". `GEMINI_MODEL` troca o modelo (vazio: `gemini-3.8-flash`) e vale para o `ai:check` e o `ai:measure` também.
   - **Lista de modelos:** `GEMINI_MODEL=gemini-3.8-flash,gemini-helium` (na ordem de preferência). Se um modelo bateu o limite diário ou está sobrecarregado (HTTP 503), a mesma leitura tenta o próximo da lista. Um modelo sem cota fica de fora até a hora que o Google disse (ou por 1 hora, se não disse); reiniciar o app esquece isso. Outros erros (chave recusada, esquema recusado com 400, rede) não trocam de modelo: aparecem como sempre.
   - O terminal diz, a cada leitura, qual modelo respondeu (e quais foram pulados). O nome do modelo não é guardado no banco.
4. Envie um arquivo seu com **Ler horário** ou **Ler plano**. O app abre a tela da leitura: "Lendo o arquivo…" e, quando a IA responde, a revisão no mesmo lugar. Você pode sair: a etiqueta "Para revisar" aparece na lista de arquivos.

O arquivo vai para o Google, que na camada gratuita pode usar o conteúdo e deixar pessoas lerem. Não envie dados sensíveis; recorte a matrícula dos prints. Se o limite por minuto estourar, a tela mostra "A IA está ocupada" e tenta de novo sozinha; se acabar a cota do dia, a leitura falha na hora com "O limite diário da IA acabou" e quantas horas esperar; se falhar de vez, oferece **Cadastrar à mão**, **Tentar de novo** e **Dispensar**.

## Medir a leitura (`npm run ai:measure`)

Mede quanto a IA acerta, com quatro arquivos inventados pelo próprio script (nenhum dado real): um plano com um projeto de 4 sprints que pesam dentro dele, um plano sem datas, um plano com carga horária e frequência no texto (confere se as 60 horas não são trocadas por outro número) e a imagem de um horário semanal.

1. Com a chave no `.env` e `AI_PROVIDER=gemini` (ou `AI_PROVIDER=gemini npm run ai:measure`), rode `npm run ai:measure`. São **quatro pedidos reais**, um por arquivo (com uma lista de modelos, cada troca é mais uma chamada).
2. Para cada arquivo aparecem o modelo que respondeu (e os tentados antes), o tempo e uma linha por conferência: **certo** ou **ERRADO**, com o que a IA leu e o que era esperado. No fim, os totais.
3. Olhe primeiro **item solto** (uma sprint lida como avaliação separada) e **sem data no plano** (uma data inventada).
4. Um arquivo que deu 429 ou 503 (em todos os modelos da lista) aparece como "FALHOU": rode de novo só ele, com `npm run ai:measure -- --only <nome>` (os nomes aparecem entre colchetes).
   - Se a cota do dia acabou (no plano grátis, 20 pedidos por dia no `gemini-3.8-flash`), a medição para e diz em quantas horas tentar. Cada leitura do app gasta pelo menos 1 pedido, e a medição gasta 4: não rode a medição no mesmo dia em que for ler arquivos de verdade.
5. Para abrir os arquivos que a IA leu: `npm run ai:measure -- --save-files /tmp/salvai-casos`.
6. Para medir o botão "Propor regra com IA": `npm run ai:measure -- --regras`. São **mais cinco pedidos**, só de texto (cinco regras de média inventadas), e por isso ficam fora da medição normal. No caso `regra-ausente` o texto não traz regra: qualquer valor é inventado.
7. Para medir a regra de média que vem com a leitura do plano: `npm run ai:measure -- --planos-regra` (**sete pedidos**). Para comparar com o jeito antigo, só com o texto: `npm run ai:measure -- --planos-regra --antes` (**mais sete**). Rode antes um só, para ver se o Google aceita o esquema: `npm run ai:measure -- --planos-regra --only plano-siglas`. Um HTTP 400 ali quer dizer que toda leitura de plano falharia.

## Testar a revisão da leitura sem IA (`AI_PROVIDER=fake`)

Sem chave ou sem internet, dá para experimentar a tela de revisão com um provedor de demonstração. **É só para teste manual no seu computador:** ele não manda nada para a internet e responde sempre a mesma leitura inventada, qualquer que seja o arquivo.

1. No `.env`, escreva `AI_PROVIDER=fake` e reinicie o `npm run dev` (o terminal diz "provedor de demonstração"). Se quiser não misturar com os seus dados, use também outra pasta em `DATA_DIR` e rode `npm run db:migrate` para ela.
2. Tenha um semestre que contenha a data de hoje, com uma disciplina (ex.: `Cálculo I`).
3. **Plano:** na disciplina, **Enviar arquivo** com qualquer PDF e **Ler plano**. Na primeira leitura aparece o aviso de privacidade. O app abre a tela da leitura ("Lendo o arquivo…") e, em uns 2 segundos, mostra a revisão.
   - Confira: "2 itens para conferir" e o aviso de que os pesos não somam 100%.
   - Em "Trabalho em grupo" (sem data, "peso 3"), **Corrigir** e **Está certo assim**: o item fica "Conferido por você".
   - Em "Prova substitutiva" (data fora do semestre), **Corrigir**: não há "Está certo assim". Mude a data para dentro do semestre e **Salvar correção**.
   - Clique num **p. 2**: o PDF ao lado vai para a página 2.
   - **Confirmar 4 itens**: o app abre a disciplina com o aviso verde; as avaliações estão na aba **Notas**.
4. **Horário:** na página do semestre, envie uma imagem ou PDF sem disciplina e **Ler horário**; a revisão abre sozinha.
   - Os dois horários de quarta conflitam: corrija um deles (ex.: 10:00 a 12:00).
   - O horário sem dia: corrija o dia ou **Descartar item**.
   - "Física Experimental" é disciplina nova: deixe **Criar disciplina nova** ou escolha **Ligar a …**.
   - **Confirmar**: o app abre o Calendário com as aulas.
5. Para tirar o provedor de demonstração, apague o valor de `AI_PROVIDER` e reinicie. Leituras que falharam podem ser tiradas da lista com **Dispensar**.

## Testar a troca de horário no meio do semestre

1. Numa disciplina com um horário cadastrado, clique nas setas ("Trocar a partir de…") da linha dele.
2. Escolha uma data no meio do semestre e mude o dia ou as horas. A caixa "O que vai acontecer" mostra quantas aulas ficam e quantas são novas.
3. **Trocar horário**: a lista passa a ter dois horários, o antigo até a véspera e o novo a partir da data. No Calendário, as semanas antes da data continuam iguais.
4. Com a data no primeiro dia do horário, ou sem mudar nada, o botão fica travado e a caixa diz o motivo.

## Roteiro: a etapa 2 inteira

Confere o critério de pronto da etapa 2: um semestre real é montado só corrigindo detalhes. Use os seus arquivos, com a IA ligada (seção acima).

1. **Semestre e disciplinas:** crie o semestre com as datas reais. No Calendário, **Feriados nacionais**: confira a lista e confirme.
2. **Horário:** na página do semestre, **Enviar print do horário** (recorte a matrícula); "Ler horário" já vem escolhido. Na revisão, confira cada aula com o print ao lado, corrija o que tiver `[!]`, decida as disciplinas novas e **Confirmar**. O Calendário abre com as aulas.
3. **Planos de ensino:** em cada disciplina, envie o plano e **Ler plano**. Confira datas e pesos com o PDF ao lado (o **p. N** leva à página), corrija ou aceite os `[!]` e **Confirmar**. As avaliações aparecem na aba **Notas** da disciplina e as provas no Calendário.
4. **Calendário:** passe pelas semanas e pelo mês. Feriados riscam as aulas do dia; provas e trabalhos aparecem com a bandeira.
5. **Sem IA:** acrescente à mão um horário, uma avaliação e um feriado que faltaram. Tudo funciona igual.
6. **IA desligada:** com `AI_PROVIDER` vazio, abra **Enviar arquivo**. A tela diz "A leitura por IA está desligada", e o botão é **Só guardar o arquivo**.
7. **Troca de horário:** se algum horário mudou no meio do semestre, use as setas da linha (seção acima).

Anote o que precisou corrigir em cada leitura: é a medida real da etapa.

## Documentação

A especificação completa (histórias de usuário, telas, modelo de dados, diagramas UML e etapas) está em [AGENTS.md](AGENTS.md).
