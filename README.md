# Salvaí

O amigo nerd que te salva antes da prova.

Salvaí é um aplicativo web de estudos: o estudante envia os arquivos da faculdade (horário, plano de ensino, slides, listas, provas) e a IA organiza tudo por semestre e disciplina. Nada é salvo sem o estudante confirmar.

**Status:** em especificação. Ainda não há código.

## O que a primeira versão vai fazer

- Organizar materiais por semestre e disciplina
- Montar o calendário de aulas e provas a partir do horário e do plano de ensino
- Calcular a média e quanto falta para passar
- Contar a história da matéria, aula a aula
- Mostrar os tópicos em um mapa mental clicável
- Tirar dúvidas citando o arquivo e a página, e resolver listas para praticar

## Stack planejada

TypeScript, Next.js, Tailwind CSS, shadcn/ui, SQLite com Drizzle ORM, React Flow, FullCalendar, Zod e Vitest. O provedor de IA fica atrás de uma interface própria, para poder ser trocado.

## Documentação

A especificação completa (histórias de usuário, telas, modelo de dados, diagramas UML e etapas) está em [AGENTS.md](AGENTS.md).
