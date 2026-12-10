# Salvaí

O amigo nerd que te salva antes da prova.

Salvaí é um aplicativo web de estudos: o estudante envia os arquivos da faculdade (horário, plano de ensino, slides, listas, provas) e a IA organiza tudo por semestre e disciplina. Nada é salvo sem o estudante confirmar.

**Status:** etapa 1 de 10 pronta. Já dá para criar semestres e disciplinas, enviar PDFs e imagens e abri-los depois. A IA entra na etapa 2.

## O que a primeira versão vai fazer

- Organizar materiais por semestre e disciplina
- Montar o calendário de aulas e provas a partir do horário e do plano de ensino
- Calcular a média e quanto falta para passar
- Contar a história da matéria, aula a aula
- Mostrar os tópicos em um mapa mental clicável
- Tirar dúvidas citando o arquivo e a página, e resolver listas para praticar

## Stack

TypeScript, Next.js, Tailwind CSS, shadcn/ui, SQLite com Drizzle ORM, React Flow, FullCalendar, Zod e Vitest. O provedor de IA fica atrás de uma interface própria, para poder ser trocado.

## Como rodar

O app roda só no seu computador, em http://127.0.0.1:3000. Ele não aceita conexões de outras máquinas e ainda não tem login, então não publique na internet.

Precisa de Node 22 e de uma pasta num sistema de arquivos com hard links (ext4, btrfs, XFS, APFS ou NTFS; pendrive em FAT ou exFAT não serve).

```bash
npm install                # dependências
cp .env.example .env       # configuração local (pasta dos dados e limite de envio)
npm run db:migrate         # cria o banco em data/salvai.db
npm run dev                # abre em http://127.0.0.1:3000
```

Para a versão otimizada: `npm run build` e depois `npm start`. Testes: `npm test`. A lista completa de comandos está na seção 6 do [AGENTS.md](AGENTS.md).

Banco e arquivos enviados ficam em `data/`, fora do Git. Copie essa pasta de vez em quando: é a sua cópia de segurança até existir a exportação pelo app.

## Roteiro: enviar, reiniciar, abrir

Confere o critério de pronto da etapa 1: um arquivo enviado aparece na disciplina depois de reiniciar o app.

1. Com o banco migrado, rode `npm run dev` e abra http://127.0.0.1:3000. Sem semestre, o app abre "Novo semestre".
2. Crie o semestre (ex.: nome `2026/2`, início 03/08/2026, fim 18/12/2026). A página do semestre abre.
3. No menu lateral, clique em **+ Disciplina** e crie `Cálculo I`. A disciplina aparece no menu com a bolinha de cor, e a página dela abre.
4. Clique em **Enviar arquivo**, escolha um PDF ou uma imagem (JPEG, PNG ou WebP, até 20 MB) e clique em **Enviar**. O arquivo aparece em "Materiais" como **Confirmado**.
5. Envie o mesmo arquivo de novo: o app avisa que ele já foi enviado e pergunta se envia mesmo assim. Clique em **Não enviar**.
6. No terminal, pare o servidor com `Ctrl+C` e rode `npm run dev` de novo.
7. Abra http://127.0.0.1:3000: o semestre abre, com `Cálculo I` no menu. Entre na disciplina e confira que o arquivo continua lá.
8. Clique no nome do arquivo: ele abre numa aba nova, com o conteúdo original (PDF no visualizador do navegador, imagem direto).

Se algo falhar: "faltam migrações" pede `npm run db:migrate`; formato recusado significa que o arquivo não é PDF, JPEG, PNG nem WebP de verdade (o app olha os bytes, não a extensão).

## Documentação

A especificação completa (histórias de usuário, telas, modelo de dados, diagramas UML e etapas) está em [AGENTS.md](AGENTS.md).
