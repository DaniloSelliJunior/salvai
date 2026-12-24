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

## Ligar a leitura por IA (Gemini)

Crie uma chave no Google AI Studio e escreva no `.env`: `GEMINI_API_KEY=<sua chave>` e `AI_PROVIDER=gemini`. Reinicie o app. O arquivo lido vai para o Google, que na camada gratuita pode usar o conteúdo: não envie dados sensíveis.

## Documentação

A especificação completa (histórias de usuário, telas, modelo de dados, diagramas UML e etapas) está em [AGENTS.md](AGENTS.md).

Os roteiros de teste à mão e os detalhes do `ai:check` e do `ai:measure` estão em [docs/testes.md](docs/testes.md).
