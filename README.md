# Catraca

Venda de ingressos para eventos pequenos: vitrine, área do organizador, check-in, painel e API
de parceiros. Construída em modo agente a partir do brief. Cada feature tem PRD, spec, plano e
contrato, e passou por uma avaliação independente.

## Como rodar

**Pré-requisitos:** Linux ou macOS, Docker com Compose v2 e Git. Node.js não é necessário para
rodar o produto: tudo roda em container. Ele só é usado pelo script opcional do fluxo do
avaliador.

| Para | Comando |
|---|---|
| Subir (a partir de um clone limpo, já com a seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` (`--volumes` apaga também os dados) |
| Rodar os gates (arquitetura, typecheck, build e testes, num banco descartável) | `./scripts/gates.sh` |
| Rodar o fluxo do avaliador (passos 2 a 16 do enunciado) contra o produto no ar | `./scripts/fluxo-do-avaliador.sh` (`--harness` inclui o passo 17) |

Detalhes da subida:
- **Duração:** a primeira subida baixa as imagens e compila; leva cerca de 1 minuto.
- **Fim:** o script termina quando `/health` responde.
- **Banco:** as migrações e a seed rodam a cada subida, e a seed é idempotente.

## Endereços

- **Produto (`$WEB`):** http://localhost:3000
- **API de parceiros (`$API`):** http://localhost:3000 (rotas em `/api/partner/...`)

Para usar outra porta, suba com `CATRACA_PORT=3101 ./scripts/up.sh`.

## Credenciais

Criadas pela seed a cada subida:

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizadora.a@catraca.dev` | `catraca-org-a` |
| Organizador B | `organizador.b@catraca.dev` | `catraca-org-b` |
| Participante | `participante@catraca.dev` | `catraca-participante` |

**Chave de parceiro** (cabeçalho `X-Api-Key` da API de parceiros): `catraca-parceiro-demo`.

É uma chave de demonstração, pública de propósito, para o avaliador. Para usar outra, suba com
`PARTNER_API_KEY=<outra> ./scripts/up.sh`. O gateway de pagamento é simulado e não usa nenhuma
chave.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD (6 features, Consumes/Provides, grafo, waves, critérios, fora de escopo) | [`docs/PRD.md`](docs/PRD.md) |
| Estado do projeto (status e relatório mais recente de cada feature) | [`docs/tracking.json`](docs/tracking.json) |
| Instruções para agentes | [`AGENTS.md`](AGENTS.md); o [`CLAUDE.md`](CLAUDE.md) aponta para ele |
| Harness | [`scripts/`](scripts/), [`compose.yaml`](compose.yaml), [`compose.gates.yaml`](compose.gates.yaml), [`Dockerfile`](Dockerfile) |

**Features** (cada pasta tem `spec.md`, `plan.md`, `contract.md` e `avaliacoes/`):

| Feature | Wave | Pasta | Relatório | PR |
|---|---|---|---|---|
| F01. Contas e acesso | 1 | [`docs/F01-contas-e-acesso/`](docs/F01-contas-e-acesso/) | [2026-12-23-1](docs/F01-contas-e-acesso/avaliacoes/2026-12-23-1.md) | [#1](https://github.com/agneto/catraca/pull/1) |
| F02. Eventos do organizador | 2 | [`docs/F02-eventos-do-organizador/`](docs/F02-eventos-do-organizador/) | [2026-12-23-1](docs/F02-eventos-do-organizador/avaliacoes/2026-12-23-1.md) | [#2](https://github.com/agneto/catraca/pull/2) |
| F03. Vitrine, compra e gateway | 3 | [`docs/F03-vitrine-compra-e-gateway-de-pagamento/`](docs/F03-vitrine-compra-e-gateway-de-pagamento/) | [2026-12-23-1](docs/F03-vitrine-compra-e-gateway-de-pagamento/avaliacoes/2026-12-23-1.md) | [#3](https://github.com/agneto/catraca/pull/3) |
| F04. API de parceiros | **4 (paralela)** | [`docs/F04-api-de-parceiros/`](docs/F04-api-de-parceiros/) | [2026-12-23-1](docs/F04-api-de-parceiros/avaliacoes/2026-12-23-1.md) | [#5](https://github.com/agneto/catraca/pull/5) |
| F05. Check-in e painel | **4 (paralela)** | [`docs/F05-check-in-e-painel/`](docs/F05-check-in-e-painel/) | [2026-12-23-1](docs/F05-check-in-e-painel/avaliacoes/2026-12-23-1.md) | [#4](https://github.com/agneto/catraca/pull/4) |
| F06. Cancelamento de evento | 5 | [`docs/F06-cancelamento-de-evento/`](docs/F06-cancelamento-de-evento/) | [2026-12-23-1](docs/F06-cancelamento-de-evento/avaliacoes/2026-12-23-1.md) | [#6](https://github.com/agneto/catraca/pull/6) |

### Wave paralela (wave 4): PRs [#5 (F04)](https://github.com/agneto/catraca/pull/5) e [#4 (F05)](https://github.com/agneto/catraca/pull/4)

Antes da wave, um commit na `main` (`de674d6`) criou os pontos de integração das duas features
no `src/app.ts`. Assim, cada branch só mexeu na própria pasta e os dois PRs entraram sem
conflito. Depois, cada feature foi feita numa worktree própria, ao mesmo tempo:
- **F04:** `../catraca-f04`, porta 3101;
- **F05:** `../catraca-f05`, porta 3102.

Em cada worktree, um subagente implementou, outro subagente avaliou e as duas avaliações rodaram
em paralelo. Os commits se intercalam:

| Hora (23/12) | Branch | Commit |
|---|---|---|
| 13:44:09 | F04 | `d99fbb8` spec, plano e contrato (**primeiro da F04**) |
| 13:44:54 | F05 | `48fab46` spec, plano e contrato (**primeiro da F05**) |
| 13:45:49 | F05 | `386c27c` código |
| 13:49:00 | F04 | `b2da86b` ajuste da spec |
| 13:49:20 | F04 | `c320aaf` código |
| 13:53:31 | F05 | `2ae41fd` relatório (**último da F05**) |
| 13:56:36 | F04 | `5e94c79` relatório (**último da F04**) |

O primeiro commit de cada PR é anterior ao último do outro. Para conferir:
`git log --format="%h %ad %s" --date=iso feat/F04-api-de-parceiros feat/F05-check-in-e-painel`,
ou a aba Commits de cada PR.

## Decisões

### Stack e por quê

Node.js 24 com TypeScript, Fastify 5, PostgreSQL 17, HTML renderizado no servidor e Docker
Compose.
- **Node.js:** é o único runtime garantido na máquina do avaliador. O produto roda em container,
  mas os scripts auxiliares rodam no host sem instalar nada.
- **TypeScript:** o `tsc` vira um gate. Quando features diferentes são escritas por agentes
  diferentes, é ele que pega uma quebra de contrato entre módulos, como um Provides usado do
  jeito errado.
- **PostgreSQL:** transações e travas de linha resolvem R07 e R11 no próprio banco, sem fila nem
  serviço extra.
- **HTML no servidor:** não há build de front-end, e toda tela pode ser verificada com `curl` (o
  avaliador independente faz isso) e com `app.inject` nos testes.
- **SQL explícito, sem ORM:** cada módulo tem o seu `*repositorio.ts`, e a trava de cada escrita
  fica visível no código.
- **Arquitetura:** um módulo por feature em `src/`. O gate `scripts/check-architecture.mjs` faz
  as importações obedecerem ao grafo de dependências do PRD.

### Como R07 vale sob concorrência

Toda escrita que muda vagas roda numa transação que começa travando a linha do evento
(`SELECT ... FOR UPDATE`, `travarEvento()` em F02). São elas:
- a compra;
- a redução de lotação;
- o cancelamento;
- e, por coerência, o check-in.

A compra, depois da trava, conta pendentes + confirmados e só então insere o ingresso. Duas
compras do mesmo evento nunca contam ao mesmo tempo: a segunda espera a primeira terminar e já
vê o ingresso dela. A vitrine e a API usam o mesmo serviço (`comprarIngresso()`, P03.2), então
disputam as mesmas vagas com a mesma regra. Compras de eventos diferentes não se bloqueiam.

Por que não as alternativas:
- **Contador na linha do evento:** duplicaria o estado.
- **`SERIALIZABLE` com nova tentativa:** obrigaria a repetir a transação.
- **Trava consultiva:** não protege quem esquecer de pedir.

A trava de linha é a menor mudança que torna a contagem e a inserção atômicas.

Como foi provado:
- **Nos gates:**
  - 10 rodadas de 30 compras simultâneas em lotação 5, pelo serviço e por HTTP na API;
  - rodadas de compras simultâneas a reduções de lotação;
  - rodadas de compras simultâneas ao cancelamento.
- **No produto, pelo avaliador independente:**
  - 3 rodadas da rajada de 30 pela vitrine (F03);
  - 3 rodadas da rajada de 30 pela API (F04).

  Todas deram exatamente 5 aceitas e 25 recusadas.
- **No fluxo do avaliador** (`scripts/fluxo-do-avaliador.sh`): roda a rajada do passo 15 em dois
  eventos novos.

### Como a resposta assíncrona do gateway foi feita

1. **A compra pede a cobrança na própria transação.** O ingresso `pending` e o pedido ao gateway
   (`gateway_requests`) são gravados juntos. O pedido tem a resposta combinada pela tabela do
   brief e a hora de responder. A compra responde sem esperar (`303` na vitrine, `202` na API).
2. **Um laço entrega as respostas.** A cada 100 ms, ele lê os pedidos vencidos com
   `FOR UPDATE SKIP LOCKED` e aplica cada resposta com
   `UPDATE tickets ... WHERE id = $1 AND status = 'pending'` (`aplicarRespostaDoGateway()`,
   P03.4).
   - Como o pedido está no banco, nada se perde se o app reiniciar.
   - Com mais de uma instância, cada resposta é entregue uma vez só.
   - Um gateway real chamaria a mesma função por webhook.
3. **A resposta tardia não desfaz o cancelamento.** O `WHERE status = 'pending'` torna a
   resposta um no-op quando o ingresso já foi cancelado ou estornado (R11). A F06 prova isso
   esperando a resposta lenta chegar depois do cancelamento.
4. **Tempos.** As faixas usadas ficam dentro das do brief, com folga para quem mede recarregando
   a página: 2,2 a 4,0 s e 31 a 37,5 s. No modo padrão, o log mostra "gateway simulado ligado
   (atrasos do brief)". Só os gates definem `GATEWAY_DELAY_SCALE=0.05`, para os testes não
   esperarem 40 s.

### Como a avaliação foi isolada do implementador

- **Quem avalia nunca implementou.** Cada avaliação foi feita por um subagente do Claude Code
  criado só para isso, com contexto vazio. Ele recebeu apenas o caminho do repositório, o
  contrato da feature e o commit a avaliar.
  - Na wave paralela, as duas features foram implementadas por outros dois subagentes, cada um na
    sua worktree.
  - Nas demais features, quem implementou foi a sessão principal, que não avaliou nenhuma.
- **Caixa-preta, pelo contrato.** O avaliador sobe o produto do zero, com volume limpo e os
  atrasos reais do gateway, e exercita cada item contra ele. Ler o código só é permitido para
  diagnosticar falha, nunca para aprovar.
- **Sem escrita no repositório.** O avaliador não pode alterar nada, só criar o relatório. O
  relatório registra data, commit, ferramenta, modelo e o veredito de cada item com a evidência
  (comando e saída).
- **Commits e relatórios.** Quem commita é o humano, nunca um agente. Cada relatório entra num
  commit próprio e nunca é editado:
  `git log --format="%h %ad" --date=iso -- docs/<feature>/avaliacoes/<relatório>.md` mostra um
  único commit.
  - Uma correção depois de uma reprovação geraria um relatório novo.
  - Nenhuma foi necessária: todos os itens foram aprovados na primeira avaliação.
