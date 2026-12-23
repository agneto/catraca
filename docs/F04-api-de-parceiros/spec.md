# Spec: F04. API de parceiros

**Complexidade:** simple (o serviço de compra já existe em F03; aqui é contrato e borda HTTP).

## 1. Visão técnica

**O que:** as três rotas do contrato fixo do brief, em JSON, autenticadas pelo cabeçalho
`X-Api-Key`:
- a listagem dos eventos à venda;
- a compra de um ingresso;
- a consulta de um ingresso de qualquer canal.

**Por que:** o parceiro vende pelo mesmo estoque da vitrine. A API não tem regra de negócio
própria: ela traduz JSON para o serviço de compra de F03 (P03.2) e o resultado de volta para o
contrato. Por isso R05, R06 e R07 valem igualmente para os dois canais.

**Escopo:**
- **Incluído:**
  - `GET /api/partner/events`;
  - `POST /api/partner/events/{eventId}/purchases`;
  - `GET /api/partner/tickets/{ticketId}`;
  - a autenticação por `X-Api-Key` e a ordem de erros do brief.
- **Consumes:**
  - P02.1 (`Evento`) e P02.3 (`listarEventosAVenda()`);
  - P03.1 (`buscarIngresso()`, `StatusDoIngresso`);
  - P03.2 (`comprarIngresso()`);
  - P03.3 (`vagasDosEventos()`);
  - P03.5 (`GatewaySimulado`, só repassado a P03.2 pelo ponto de composição).
- **Provides:**
  - P04.1: as três rotas, em `src/parceiros/rotas.ts` (`registrarApiDeParceiros()`);
  - P04.2: a autenticação por `X-Api-Key`, em `src/parceiros/autenticacao.ts`.
- **Fora:** cadastro de parceiros, várias chaves, limites de taxa, paginação (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `src/parceiros/autenticacao.ts` | hook que exige `X-Api-Key` em todo `/api/partner/*` (comparação em tempo constante) |
| `src/parceiros/validacao.ts` | valida o corpo da compra (`buyerEmail`, `cardNumber`) |
| `src/parceiros/respostas.ts` | formato JSON de evento, de compra, de ingresso e dos erros |
| `src/parceiros/rotas.ts` | as três rotas e a tradução dos motivos de recusa de P03.2 |

O ponto de composição (`src/app.ts`) já chama `registrarApiDeParceiros(app, { db, gateway,
chave })` desde a preparação da wave 4; a chave vem de `PARTNER_API_KEY` (`src/shared/config.ts`).

```mermaid
graph LR
    P[Parceiro] -->|X-Api-Key| A["autenticacao.ts (401)"]
    A --> R["rotas.ts"]
    R --> V["validacao.ts (422)"]
    R --> C["P03.2 comprarIngresso (404 / 409 / 202)"]
    R --> L["P02.3 listarEventosAVenda + P03.3 vagas"]
    R --> T["P03.1 buscarIngresso"]
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| Onde fica a regra de compra | só em P03.2; a API traduz motivos para códigos HTTP | lógica própria da API | um único caminho para R07 nos dois canais |
| Autenticação | hook `onRequest` no prefixo `/api/partner`, antes de qualquer parse | checar em cada rota | rota nova sob o prefixo já nasce protegida |
| Comparação da chave | `timingSafeEqual` sobre o hash SHA-256 dos dois lados | `===` | nada a perder; evita vazar a chave por tempo |
| Corpo inválido | JSON malformado, corpo ausente, content-type diferente de `application/json`, campo faltando, tipo errado, e-mail mal formado ou cartão sem 16 dígitos → `422 invalid_request` | o `400` padrão do Fastify | o contrato do brief manda `422`; o tratamento de erro do prefixo converte |
| Ordem dos erros | chave → corpo → evento → vaga, exatamente como o brief | — | um corpo inválido para evento inexistente responde `422`, não `404` |
| Fora do contrato | rota inexistente sob `/api/partner`: chave primeiro (`401`), depois `404 {"error":"not_found"}`; falha inesperada: `500 {"error":"internal_error"}` | o padrão do Fastify | nenhuma resposta da API sai fora do formato `{"error": ...}` |
| `startsAt` | ISO 8601 com o fuso de São Paulo (`2026-12-05T21:00:00-03:00`) | UTC com `Z` | igual ao exemplo do brief |

## 4. Componentes

| Rota | Sucesso | Erros, nesta ordem |
|---|---|---|
| `GET /api/partner/events` | `200` com a lista (ordem de início) | `401` |
| `POST /api/partner/events/{eventId}/purchases` | `202` `{ticketId, code, status: "pending"}` | `401`, `422`, `404 event_not_available`, `409 sold_out` |
| `GET /api/partner/tickets/{ticketId}` | `200` `{ticketId, code, eventId, status, checkedIn}` | `401`, `404 ticket_not_found` |

**Validação do corpo da compra:**
- `buyerEmail`: string com formato de e-mail (`algo@dominio.tld`, sem espaços), até 254 caracteres;
- `cardNumber`: string com exatamente 16 dígitos.

## 5. Contratos HTTP

| Situação | Status | Corpo |
|---|---|---|
| Sem `X-Api-Key` ou chave errada, nas três rotas | 401 | `{"error":"unauthorized"}` |
| Corpo inválido | 422 | `{"error":"invalid_request"}` |
| Evento inexistente, em rascunho ou cancelado | 404 | `{"error":"event_not_available"}` |
| Sem vaga | 409 | `{"error":"sold_out"}` |
| Ingresso inexistente | 404 | `{"error":"ticket_not_found"}` |

Exemplos (do brief):

```json
GET /api/partner/events → 200
[{ "id": "evt_8f2k", "name": "Jazz no Porão", "startsAt": "2026-12-05T21:00:00-03:00", "priceCents": 10000, "availableSeats": 2 }]

POST /api/partner/events/{eventId}/purchases  { "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" } → 202
{ "ticketId": "tkt_51xq", "code": "K7Q2M9XA", "status": "pending" }

GET /api/partner/tickets/{ticketId} → 200
{ "ticketId": "tkt_51xq", "code": "K7Q2M9XA", "eventId": "evt_8f2k", "status": "confirmed", "checkedIn": false }
```

## 6. Modelo de dados

Nenhuma tabela nova. A compra pela API grava em `tickets` (F03) com `channel = 'partner'`,
`buyer_user_id` nulo e `buyer_email` do corpo.

## 7. Estratégia de testes

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/parceiros/autenticacao.test.ts` | sem cabeçalho e com chave errada → `401` nas três rotas, inclusive com corpo inválido ou evento inexistente (a chave vem primeiro) | F04-AC04 |
| `tests/parceiros/eventos.test.ts` | rascunho fora, publicado dentro com os 5 campos; `priceCents` e `startsAt` com fuso; `availableSeats` cai com compra pendente | F04-AC01, **CF05** |
| `tests/parceiros/compra.test.ts` | `202` com `pending` sem esperar; cada caso de `422`; `422` antes de `404`; rascunho e inexistente → `404`; esgotado → `409` | F04-AC02, F04-AC03, F04-AC04, **CF05** |
| `tests/parceiros/concorrencia.test.ts` | rodadas de 30 compras HTTP simultâneas em lotação 5: exatamente 5 `202` e 25 `409` | F04-AC03 |
| `tests/parceiros/ingressos.test.ts` | consulta com os 5 campos; `confirmed` e `declined` depois do gateway; ingresso da vitrine consultável; inexistente → `404` | F04-AC05, **CF06** |
| `tests/parceiros/vitrine-e-api.test.ts` | compra pela API reduz as vagas da vitrine; vitrine esgota e a API responde `409` | **CF06** |

**CF05 e CF06** são cobertos aqui, pela consumidora, como manda a regra de ouro.
