# Spec: F06. Cancelamento de evento

**Complexidade:** simple (uma transição e o efeito nos ingressos, numa transação).

## 1. Visão técnica

**O que:**
- a ação "Cancelar evento" na página de gestão, só para evento publicado;
- a transição irreversível: o evento vira `cancelled`, confirmados viram `refunded` e pendentes
  viram `cancelled`, na mesma transação.

**Por que:** é a última peça de R11. As outras superfícies (vitrine, API, check-in, painel) já
leem o status do evento e dos ingressos. Por isso o cancelamento só precisa deixar o banco no
estado certo, de uma vez, com o evento travado. A proteção contra a resposta tardia do gateway já
existe em F03 (P03.4); aqui ela é provada.

**Escopo:**
- **Incluído:**
  - a seção `cancelamento` (ordem 40) na página de gestão;
  - `POST /organizador/eventos/{id}/cancelar`;
  - a transição do evento e dos ingressos.
- **Consumes:**
  - P01.2 (o prefixo `/organizador` já chega protegido);
  - P02.1 (`Evento`) e P02.2 (`adicionarSecao()`, `responderPaginaDeGestao()`, `buscarEventoDoOrganizador()`, `responderEventoNaoEncontrado()`);
  - P02.4 (`travarEvento()`);
  - P03.1 (a tabela `tickets`) e P03.4 (a resposta do gateway só muda `pending`);
  - P04.1 e P05.1/P05.2 nos testes de integração: a API, o check-in e o painel precisam refletir o cancelamento.
- **Provides:**
  - P06.1: a seção e a ação de cancelamento, em `src/cancelamento/rotas.ts` (`registrarCancelamento()`);
  - P06.2: `cancelarEvento()` em `src/cancelamento/cancelamento.ts`, com o estado final de R11.
- **Fora:** desfazer o cancelamento, estorno real no gateway, aviso aos compradores (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `src/cancelamento/repositorio.ts` | a transição do evento e dos ingressos, em SQL |
| `src/cancelamento/cancelamento.ts` | a regra: trava o evento, só publicado, aplica a transição |
| `src/cancelamento/paginas.ts` | HTML da seção de cancelamento |
| `src/cancelamento/rotas.ts` | registra a seção e a rota |
| `src/app.ts` | chama `registrarCancelamento(app, { db, extensoes })` |

```mermaid
sequenceDiagram
    participant O as Organizador dono
    participant R as rotas.ts
    participant DB as PostgreSQL
    participant G as Gateway (depois)
    O->>R: POST /organizador/eventos/{id}/cancelar
    R->>DB: buscarEventoDoOrganizador (404 para os outros)
    R->>DB: BEGIN; SELECT evento FOR UPDATE
    alt não publicado
        R-->>O: 409 "Só eventos publicados podem ser cancelados"
    else publicado
        R->>DB: events.status = cancelled
        R->>DB: confirmed → refunded; pending → cancelled
        R->>DB: COMMIT
        R-->>O: 303 página de gestão ("Evento cancelado")
    end
    G->>DB: UPDATE tickets ... WHERE status = 'pending' (nada muda)
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| Quando os ingressos mudam | na mesma transação do cancelamento | um processo em segundo plano dentro dos 10 s | o organizador espera alguns milissegundos a mais; em troca, nunca existe evento cancelado com ingresso pendente ou confirmado |
| Concorrência | trava o evento (`FOR UPDATE`) antes de qualquer mudança | — | compras, redução de lotação e check-in do mesmo evento esperam o cancelamento terminar; uma compra que chega depois encontra o evento fora de venda |
| Resposta tardia do gateway | nada a fazer aqui: P03.4 só muda `pending` | marcar os pedidos ao gateway como descartados | a resposta é entregue e vira no-op; o teste prova |
| Escrita no evento | o `UPDATE events` mora no repositório de F06 | uma função de F02 | F02 já trata `cancelled` como somente leitura e terminal; F06 é a única dona da transição |
| Resposta da ação | `303` para a página de gestão (PRG); recusa com `409` e a mensagem na seção | sempre `200` | o recarregamento não reenvia o cancelamento |

## 4. Componentes

**Seção `cancelamento` (ordem 40):**
- **publicado:** o aviso de que é irreversível e o botão "Cancelar evento", com confirmação no navegador;
- **rascunho:** "Só eventos publicados podem ser cancelados", sem botão;
- **cancelado:** nada (a seção de dados de F02 já mostra "Evento cancelado" e esconde os formulários).

**Rota:**

| Método e caminho | Faz |
|---|---|
| `POST /organizador/eventos/{id}/cancelar` | evento do dono (senão 404 sem dados); `cancelarEvento()`; `303 → /organizador/eventos/{id}` |

## 5. Contratos HTTP

| Situação | Status | Mensagem |
|---|---|---|
| Cancelamento aceito | 303 | página de gestão com "Evento cancelado" |
| Rascunho ou já cancelado | 409 | "Só eventos publicados podem ser cancelados" |
| Editar ou publicar evento cancelado | 409 | "Evento cancelado não pode ser alterado" (F02) |
| Evento de outro organizador ou inexistente | 404 | "Evento não encontrado" (F02) |
| Participante / visitante | 403 / 303 para o login | (F01) |

## 6. Modelo de dados

Nenhuma tabela nova.
- **`events`:** `status = 'cancelled'`, `cancelled_at = now()`.
- **`tickets`:** `confirmed → refunded` e `pending → cancelled`, com `decided_at` preenchido se ainda estava vazio. Recusados e checked-in não mudam de coluna. Um confirmado com check-in vira `refunded` e deixa de contar em Check-ins (R12).

## 7. Estratégia de testes

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/cancelamento/cancelamento.test.ts` | botão só em publicado; cancelado sai da vitrine e a gestão de F02 recusa edição e publicação; cancelar de novo e cancelar rascunho → 409; só o dono cancela | F06-AC01, F06-AC04, **CF10** |
| `tests/cancelamento/ingressos.test.ts` | confirmado → estornado e pendente lento → cancelado na hora; a resposta lenta chega depois e não muda nada; aprovação e recusa tardias controladas; recusado de antes não muda; 5 rodadas de 20 compras simultâneas ao cancelamento terminam sem ingresso vivo | F06-AC02, F06-AC03, **CF11** |
| `tests/cancelamento/superficies.test.ts` | some da listagem da API, compra → `404 event_not_available`, consulta mostra `refunded` e `cancelled`; check-in → "Evento cancelado"; painel zera e conta os estornados | **CF12**, **CF13** |

**CF10 a CF13** são cobertos aqui, pela consumidora, como manda a regra de ouro.
