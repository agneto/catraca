# Spec: F03. Vitrine, compra e gateway de pagamento

**Complexidade:** complex (concorrência e processamento assíncrono).

## 1. Visão técnica

**O que:**
- a vitrine (`/`) com os eventos à venda e as vagas disponíveis;
- a compra de um ingresso pelo participante, com o número do cartão;
- "Meus ingressos" (`/meus-ingressos`), com evento, status e código;
- o gateway de pagamento simulado do brief e a aplicação das suas respostas;
- a regra de lotação na edição (R03), registrada no ponto de extensão de F02.

**Por que:** é aqui que mora o coração do produto. O serviço de compra é o único caminho para
criar ingresso, usado também pela API de parceiros (F04). Concentrar nele a trava do evento e a
contagem de vagas é o que garante R07 para os dois canais ao mesmo tempo.

**Escopo:**
- **Incluído:**
  - `GET /`, `POST /eventos/{id}/comprar` e `GET /meus-ingressos`;
  - o serviço de compra (P03.2), com R05, R06 e R07 sob concorrência;
  - o gateway simulado (P03.5) e o processamento da resposta (P03.4);
  - o cálculo de vagas (P03.3) e o validador de lotação (R03) no P02.4.
- **Consumes:**
  - P01.1 (`request.usuario`), P01.2 (`exigirParticipante`), P01.3 (`pagina()`);
  - P02.1 (`Evento`), P02.3 (`estaAVenda()`, `listarEventosAVenda()`);
  - P02.4 (`travarEvento()` e `adicionarValidadorDeLotacao()`).
- **Provides:**
  - P03.1: tipo `Ingresso`, `StatusDoIngresso`, `ROTULO_DO_INGRESSO` em `src/vendas/tipos.ts` e as consultas de `src/vendas/repositorio.ts`;
  - P03.2: `comprarIngresso()` em `src/vendas/compra.ts`;
  - P03.3: `calcularVagas()`, `vagasDoEvento()` e `vagasDosEventos()` em `src/vendas/vagas.ts`;
  - P03.4: `aplicarRespostaDoGateway()` em `src/vendas/gateway.ts`;
  - P03.5: `GatewaySimulado` e `regraDoCartao()` em `src/vendas/gateway.ts`.
- **Fora:** mais de um ingresso por compra, meios de pagamento além do cartão, gateway real
  (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `migrations/003_vendas.sql` | tabelas `tickets` e `gateway_requests` |
| `src/vendas/tipos.ts` | `Ingresso`, status, rótulos do brief e mensagens |
| `src/vendas/codigo.ts` | código do ingresso: 8 caracteres de um alfabeto sem ambiguidades |
| `src/vendas/repositorio.ts` | SQL de ingressos e de contagem de vagas |
| `src/vendas/vagas.ts` | R05 e o validador de lotação (R03) |
| `src/vendas/gateway.ts` | tabela do brief, gateway simulado e aplicação da resposta |
| `src/vendas/compra.ts` | serviço de compra (R05, R06, R07) |
| `src/vendas/paginas.ts` | HTML da vitrine e de "Meus ingressos" |
| `src/vendas/rotas.ts` | rotas da vitrine, da compra e de "Meus ingressos" |
| `src/shared/config.ts` | `GATEWAY_DELAY_SCALE` (padrão 1) |
| `src/app.ts` | registra vendas e a regra de lotação; desliga a página provisória de `/` |
| `src/server.ts` | cria o gateway simulado, liga o laço de entrega e o para no desligamento |

```mermaid
sequenceDiagram
    participant P as Participante
    participant R as rotas.ts
    participant C as compra.ts
    participant DB as PostgreSQL
    participant G as GatewaySimulado
    P->>R: POST /eventos/{id}/comprar (cartão)
    R->>C: comprarIngresso()
    C->>DB: BEGIN; SELECT evento FOR UPDATE
    C->>DB: conta pendentes + confirmados
    alt sem vaga
        C-->>R: esgotado (409 "Ingressos esgotados")
    else com vaga
        C->>DB: INSERT ticket pending (preço do evento)
        C->>G: solicitarCobranca(tx): INSERT gateway_requests (respond_at)
        C->>DB: COMMIT
        R-->>P: 303 /meus-ingressos (pendente)
    end
    loop a cada 100 ms
        G->>DB: respostas vencidas (FOR UPDATE SKIP LOCKED)
        G->>DB: UPDATE tickets ... WHERE status = 'pending'
    end
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| R07 sob concorrência | transação que trava a linha do evento (`SELECT ... FOR UPDATE`), conta pendentes + confirmados e só então insere | contador na linha do evento; `SERIALIZABLE` com nova tentativa | compras do mesmo evento são serializadas; com eventos pequenos, a fila é curta |
| Resposta do gateway | `UPDATE ... WHERE status = 'pending'` | ler e decidir em código | resposta tardia vira no-op; é o que protege o cancelamento (F06) |
| Gateway assíncrono | a compra grava o pedido de cobrança, com a hora da resposta, na mesma transação do ingresso; um laço lê as respostas vencidas a cada 100 ms | `setTimeout` em memória | até 100 ms de atraso extra; em troca, nada se perde se o app reiniciar, e várias instâncias não entregam duas vezes (`SKIP LOCKED`) |
| Faixas de atraso | rápido 2,2–4,0 s; lento 31–37,5 s | as faixas exatas do brief | a folga cobre o intervalo do laço e o de quem mede de fora (recarregando a página), e mantém a resposta dentro do que o brief promete |
| Atraso nos testes | `GATEWAY_DELAY_SCALE` multiplica o atraso; só os gates o definem | atraso real nos testes | o modo padrão usa sempre a escala 1 |
| Preço do ingresso | `price_cents` copiado do evento na compra | ler o preço atual do evento | mudança de preço vale só para as compras seguintes (R03), e a receita (R12) soma o preço pago |
| Código | 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, índice único, nova tentativa se colidir | UUID | código curto para digitar na porta; 32⁸ combinações |
| Cartão | exatamente 16 dígitos, espaços ignorados; só o final (4 dígitos) é gravado | gravar o número | nenhum dado de cartão completo no banco |

## 4. Componentes

**Rotas:**

| Método e caminho | Quem | Faz |
|---|---|---|
| `GET /` | todos | vitrine: nome, início, local, preço e vagas disponíveis de cada evento à venda |
| `POST /eventos/{id}/comprar` | participante | `comprarIngresso()`; `303 → /meus-ingressos?compra={ticketId}` |
| `GET /meus-ingressos` | participante | os ingressos da conta, do mais recente para o mais antigo |

**Vitrine, por quem vê:**
- **visitante:** convite para entrar ou criar conta, sem formulário de compra;
- **participante:** campo do cartão e o botão "Comprar ingresso";
- **organizador:** "Compras são feitas com uma conta de participante.";
- **evento sem vaga:** "Ingressos esgotados" no lugar da compra, para todos.

**Serviço de compra (`comprarIngresso`):**
1. valida o cartão (16 dígitos) antes de abrir a transação;
2. trava o evento; se não estiver à venda, "Evento indisponível";
3. conta as vagas ocupadas; se não houver vaga, "Ingressos esgotados";
4. insere o ingresso `pending` com o preço do evento e um código novo;
5. pede a cobrança ao gateway, na mesma transação, e devolve o ingresso sem esperar a resposta.

**Gateway simulado:**

| Final do cartão | Resposta | Atraso (brief) | Atraso usado |
|---|---|---|---|
| 0001 | aprovado | 2–5 s | 2,2–4,0 s |
| 0002 | recusado | 2–5 s | 2,2–4,0 s |
| 0003 | aprovado | 30–40 s | 31–37,5 s |
| 0004 | recusado | 30–40 s | 31–37,5 s |
| outro | recusado | 2–5 s | 2,2–4,0 s |

## 5. Contratos HTTP

| Situação | Status | Mensagem |
|---|---|---|
| Compra aceita | 303 | redireciona para "Meus ingressos" com o ingresso pendente |
| Cartão sem exatamente 16 dígitos | 422 | "Número do cartão deve ter 16 dígitos" |
| Evento inexistente, em rascunho ou cancelado | 404 | "Evento indisponível" |
| Sem vaga | 409 | "Ingressos esgotados" |
| Visitante compra ou abre "Meus ingressos" | 303 | `/entrar?voltar=...` (F01) |
| Organizador compra ou abre "Meus ingressos" | 403 | "Acesso restrito" (F01) |
| Edição de F02 com lotação abaixo das ocupadas | 422 | "A lotação não pode ficar menor que as vagas ocupadas (N)" |

## 6. Modelo de dados

**Tabela `tickets`:**

| Coluna | Tipo | Nulo | Padrão | Descrição |
|---|---|---|---|---|
| `id` | `text` | não | — | `tkt_` + 12 base32 |
| `event_id` | `text` | não | — | FK `events(id)` |
| `code` | `text` | não | — | 8 caracteres, índice único |
| `status` | `text` | não | `'pending'` | CHECK em `pending`, `confirmed`, `declined`, `cancelled`, `refunded` |
| `checked_in`, `checked_in_at` | `boolean`, `timestamptz` | não, sim | `false`, — | preenchidos por F05 |
| `price_cents` | `integer` | não | — | preço pago, CHECK `> 0` |
| `channel` | `text` | não | — | `storefront` ou `partner` |
| `buyer_user_id` | `text` | sim | — | FK `users(id)`; nulo na compra por parceiro |
| `buyer_email` | `text` | não | — | |
| `card_last4` | `text` | não | — | final do cartão |
| `created_at`, `decided_at` | `timestamptz` | não, sim | `now()`, — | `decided_at`: quando o gateway respondeu |

**Tabela `gateway_requests`** (só do gateway simulado):

| Coluna | Tipo | Nulo | Descrição |
|---|---|---|---|
| `ticket_id` | `text` | não | PK, FK `tickets(id)` |
| `approved` | `boolean` | não | resposta combinada pela tabela do brief |
| `respond_at` | `timestamptz` | não | quando responder |
| `delivered_at` | `timestamptz` | sim | quando a resposta foi aplicada |

**Índices:** `tickets_event_status_idx (event_id, status)`, `tickets_buyer_idx (buyer_user_id,
created_at)` e `gateway_requests_due_idx (respond_at) WHERE delivered_at IS NULL`.

## 7. Estratégia de testes

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/vendas/vitrine.test.ts` | rascunho fora, publicado dentro com as vagas; forma de comprar por papel; esgotado na vitrine e na tentativa | F03-AC01, F03-AC04, **CF03** |
| `tests/vendas/compra.test.ts` | nasce pendente, aparece em "Meus ingressos" com código e confirma; pendente ocupa vaga e a recusa libera; finais recusados; cartão inválido; rascunho indisponível; códigos únicos; conta nova compra e vê só os seus; visitante e organizador não compram | F03-AC02, F03-AC03, F03-AC07, F03-AC08, **CF02** |
| `tests/vendas/gateway.test.ts` | tabela do brief; atrasos sorteados dentro das faixas na escala 1; resposta tardia não muda ingresso fora de pendente; entrega por outra instância, uma vez só; laço de entrega | F03-AC08, P03.4 |
| `tests/vendas/concorrencia.test.ts` | 10 rodadas de 30 compras simultâneas em lotação 5: exatamente 5 vendidas; compras simultâneas com reduções de lotação nunca passam da lotação | F03-AC05 |
| `tests/vendas/lotacao.test.ts` | com 2 ocupadas, lotação não cai para 1 e sobe para 3; preço novo só para compras seguintes | F03-AC06, **CF04** |

**CF02, CF03 e CF04** são cobertos aqui, pela consumidora, como manda a regra de ouro.
