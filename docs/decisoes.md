# Decisões do Salvaí

Cada decisão com o motivo. Decisão nova entra no fim da tabela, no mesmo commit da mudança. A regra que vale está na [especificação](especificacao.md).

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
| Do plano, os tópicos não são lidos agora. A etapa 2 salvava só provas e trabalhos, com regra de média e faltas como texto copiado, com a página; desde a etapa 3, a confirmação da mesma leitura salva também a regra, já estruturada, e os dados da disciplina (professor, presença mínima, carga horária), e o texto copiado continua no rascunho | Cada etapa cria só as tabelas que usa. Resposta menor arrisca menos um JSON cortado. Custo: a etapa 4 lê o plano de novo |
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
| Chave recusada (401, 403) com a mensagem fixa "A chave da IA não foi aceita pelo Google."; nenhuma mensagem do provedor é guardada ou mostrada no app (só o `ai:check` e o `ai:measure`, com arquivos sintéticos, mostram o `detail`) | Diz ao estudante o que fazer sem arriscar copiar a chave ou o conteúdo do arquivo |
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
