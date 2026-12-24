<p align="center">
  <img src="docs/img/banner.png" alt="Salvaí" width="100%">
</p>

<h3 align="center">Seu horário e seus planos de ensino viram calendário, notas e presença.</h3>

<p align="center">
  <a href="https://github.com/DaniloSelliJunior/salvai/actions/workflows/ci.yml"><img src="https://github.com/DaniloSelliJunior/salvai/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/SQLite-Drizzle-003B57?logo=sqlite&logoColor=white" alt="SQLite com Drizzle">
  <img src="https://img.shields.io/badge/IA-Gemini-8E75B2?logo=googlegemini&logoColor=white" alt="Gemini">
</p>

<p align="center">
  <a href="#telas">Telas</a> ·
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#como-rodar">Como rodar</a> ·
  <a href="#andamento">Andamento</a>
</p>

---

## O problema

Datas de prova num PDF, fórmula da média num slide, horário num print e faltas contadas de cabeça. Ferramentas de anotação resolvem isso só se o próprio aluno organizar tudo.

No Salvaí você envia o arquivo, a IA lê, **você confere** e o resto se monta sozinho.

## Telas

> Os dados das imagens são inventados.

| Calendário | Revisão do plano de ensino |
|:---:|:---:|
| ![Calendário da semana](docs/img/calendario.png) | ![Revisão do plano com a regra de média](docs/img/revisao.png) |
| **Notas** | **Presença** |
| ![Média, situação e quanto falta](docs/img/notas.png) | ![Presença aula a aula](docs/img/presenca.png) |
| **Regra de média** | **Visão geral da disciplina** |
| ![Editor da regra de média](docs/img/regra.png) | ![Visão geral da disciplina](docs/img/disciplina.png) |

<details>
<summary><b>No celular</b></summary>
<br>
<p align="center">
  <img src="docs/img/celular-calendario.png" alt="Calendário no celular" width="30%">
  <img src="docs/img/celular-notas.png" alt="Notas no celular" width="30%">
  <img src="docs/img/celular-presenca.png" alt="Presença no celular" width="30%">
</p>
</details>

## Funcionalidades

### Leitura com IA
- Lê o **print do horário** e o **plano de ensino** (PDF ou imagem)
- Traz provas, trabalhos, datas, carga horária, professor e presença mínima
- Entende a **regra de média**, mesmo com siglas: em `0,75 × MP + 0,25 × MT`, liga MP às provas
- Avisa quando o próprio plano se contradiz
- Mostra o arquivo ao lado para conferir, e **nada é salvo sem confirmação**
- Fila com acompanhamento, nova tentativa automática e cancelamento

### Notas
- Média, situação e **quanto falta para passar**
- Pesos, grupos, nota mínima, descarte, substitutiva e recuperação
- **Simulação** das notas que faltam, sem salvar nada

### Calendário e presença
- Visão por semana e por mês, com aulas, avaliações e feriados
- Presença aula a aula ou em lote, e quantas horas ainda dá para faltar
- Troca de horário no meio do semestre, sem mexer nas aulas passadas

### Arquivos
- Organizados por semestre e disciplina
- Aviso de arquivo repetido, renomear, mover e apagar com o impacto escrito antes

**Tudo tem cadastro manual: o app funciona sem IA.**

## Arquitetura

<img src="public/brand/mascote/toni-estudando.webp" alt="" width="150" align="right">

A regra que guia o projeto: **a IA interpreta, o código calcula.** O modelo entende o texto do professor; as contas saem de funções puras e testadas.

```mermaid
flowchart LR
  UI[Telas<br>Next.js] --> A[Server Actions<br>e rotas]
  A --> S[Serviços]
  S --> D[Domínio<br>regras puras]
  S --> DB[(SQLite)]
  UI --> DB
  A --> DB
  S --> F[(Arquivos)]
  DB --> Q[Processador<br>da fila]
  Q --> P[Interface<br>do provedor]
  S -->|proposta da regra| P
  P --> G[Gemini]
  P --> K[Provedor falso<br>para testes]
```

Telas e ações também usam o domínio direto, e ele não conhece banco, rede nem React.

### O caminho de uma leitura

```mermaid
sequenceDiagram
  actor E as Estudante
  participant App
  participant Fila as Fila (SQLite)
  participant IA as Gemini
  E->>App: envia o arquivo e pede a leitura
  App->>Fila: cria a tarefa
  Fila->>IA: arquivo, instruções e formato esperado
  IA-->>Fila: resposta em JSON
  Fila->>Fila: valida com Zod e monta o rascunho
  App-->>E: revisão com o arquivo ao lado
  E->>App: corrige e confirma
  App->>Fila: grava tudo numa transação
```

### Modelo de dados (resumido)

```mermaid
erDiagram
  SEMESTRE ||--o{ DISCIPLINA : tem
  SEMESTRE ||--o{ EVENTO : tem
  DISCIPLINA ||--o{ HORARIO : tem
  HORARIO ||--o{ AULA : gera
  DISCIPLINA ||--o{ AVALIACAO : tem
  SEMESTRE ||--o{ MATERIAL : guarda
  MATERIAL ||--o{ LEITURA_IA : "é lido em"
```

### Decisões de projeto

| Decisão | Por quê | O que custa |
|---|---|---|
| Revisão obrigatória | A leitura pode errar, e o erro viraria data ou nota errada | Um passo a mais |
| Fila no próprio SQLite | A camada gratuita falha, e a tela não pode travar | Uma leitura por vez |
| Provedor atrás de interface | Testar sem chamar a API e trocar de modelo | Uma camada a mais |
| SQLite e arquivos locais | Os dados ficam na máquina do estudante | Sem acesso de outro aparelho |
| Validação com Zod | A resposta do modelo é entrada não confiável | Resposta fora do formato é recusada |

### Organização

```
src/
  app/          rotas e telas
  actions/      ações dos formulários
  components/   interface, por assunto
  services/     casos de uso
  domain/       regras puras: média, aulas, presença
  db/           esquema, migrações e consultas
  ai/           provedor e instruções
  storage/      arquivos
  http/         proteções das rotas
tests/          espelha src/, mais os testes no navegador
```

## Qualidade

- **Testes** de domínio, banco, serviços, componentes e fluxos no navegador, a 1280 e 390 px
- **CI** no GitHub Actions: lint, tipos, testes e build a cada push
- **Acessibilidade:** uso por teclado, nomes para leitor de tela e contraste conferido
- **Medição da IA** com planos inventados de gabarito conhecido (`npm run ai:measure`)

## Privacidade e segurança

- O servidor só aceita conexões da própria máquina e confere a origem dos pedidos
- A chave da IA fica só no `.env`, fora do Git e fora do navegador
- Arquivos são salvos pelo ID, nunca pelo nome original
- A IA só lê quando você pede

> [!WARNING]
> Na camada gratuita, o Google pode usar o conteúdo enviado. Não envie dados sensíveis e recorte a matrícula dos prints.

> [!IMPORTANT]
> O app ainda não tem login. Não o deixe acessível pela internet.

## Como rodar

**Precisa de:** Node 22 (22.9 ou mais novo) e um sistema de arquivos com hard links (ext4, btrfs, APFS ou NTFS).

```bash
git clone https://github.com/DaniloSelliJunior/salvai.git
cd salvai
npm install
cp .env.example .env
npm run db:migrate
npm run dev
```

Abra http://127.0.0.1:3000.

### Ligar a IA

1. Crie uma chave gratuita no [Google AI Studio](https://aistudio.google.com/).
2. No `.env`:
   ```
   AI_PROVIDER=gemini
   GEMINI_API_KEY=sua-chave
   ```
3. Reinicie o app.

Sem chave, use `AI_PROVIDER=fake` para ver a revisão com uma leitura de demonstração.

<details>
<summary><b>Configuração</b></summary>

| Variável | Para que serve | Padrão |
|---|---|---|
| `DATA_DIR` | Pasta do banco e dos arquivos | `./data` |
| `MAX_UPLOAD_MB` | Tamanho máximo por arquivo | 20 |
| `AI_PROVIDER` | Vazio, `gemini` ou `fake` | vazio |
| `GEMINI_API_KEY` | Chave do Google AI Studio | |
| `GEMINI_MODEL` | Um modelo ou lista em ordem de preferência | `gemini-3.8-flash` |

</details>

<details>
<summary><b>Comandos</b></summary>

| Comando | O que faz |
|---|---|
| `npm run dev` | Desenvolvimento |
| `npm run build` e `npm start` | Versão otimizada |
| `npm test` | Testes |
| `npm run test:browser` | Testes no navegador (precisa do Google Chrome) |
| `npm run lint` · `npm run typecheck` | Conferências |
| `npm run db:migrate` | Cria ou atualiza o banco (repita após um `git pull` com migração) |
| `npm run ai:check` | Confere a conexão com o Gemini (gasta cota) |
| `npm run ai:measure` | Mede o acerto da leitura (gasta cota) |
| `npm run docs:prints` | Gera de novo as telas deste README (precisa do Google Chrome) |

Roteiros à mão, detalhes do `ai:check` e do `ai:measure` e a lista de modelos: [docs/testes.md](docs/testes.md).

</details>

**Backup:** pare o app e copie a pasta `data/` inteira.

## Andamento

| Etapa | Entrega | Situação |
|---|---|---|
| 1. Base | Semestres, disciplinas e arquivos | ✅ |
| 2. Calendário | Leitura do horário e do plano | ✅ |
| 3. Notas | Média, simulação e presença | ✅ |
| 4. Tópicos | Tópicos ligados aos materiais e história da matéria | 🔜 próxima |
| 5. Mapa mental | Visão da matéria em mapa | |
| 6. Chat e prática | Dúvidas com fonte e resolução de listas | |
| 7. Revisão | Flashcards com revisão espaçada | |
| 8. Tarefas | Prazos e lembretes | |
| 9. Agenda | Exportar para o calendário | |
| 10. Colegas | Login e hospedagem | |

**Limitações de hoje:** um usuário, sem exportação dos dados, e a leitura depende da disponibilidade da camada gratuita.

---

<p align="center">
  <img src="public/brand/mascote/toni-acenando.webp" alt="" width="110"><br>
  Feito por <a href="https://github.com/DaniloSelliJunior">Danilo Selli Junior</a>, estudante de Ciência da Computação na UFSCar.<br>
  <a href="https://www.linkedin.com/in/danilo-selli-1006aa38b/">LinkedIn</a> · <a href="docs/especificacao.md">Especificação completa</a>
</p>
