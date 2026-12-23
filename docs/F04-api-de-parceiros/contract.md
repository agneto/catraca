# Contrato: F04. API de parceiros

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado, com a seed e o gateway nos atrasos do brief | `./scripts/up.sh` sem erro (numa worktree, com `CATRACA_PORT` e `COMPOSE_PROJECT_NAME` próprios); `curl -s $API/health` → `{"status":"ok"}`; `docker compose logs app` mostra "gateway simulado ligado (atrasos do brief)" |
| Chave de parceiro | `KEY` = a chave da seção Credenciais do `README.md` |
| Sessões da organizadora A e da participante da seed | como no contrato de F03 (`POST $WEB/entrar`) |
| Acesso ao banco, só para conferir | `docker compose exec -T db psql -U catraca -tAc "<consulta>"` |

Variáveis: `API` e `WEB` são o mesmo endereço (`http://localhost:3000`, ou a porta da worktree).
Eventos são criados e publicados pela organizadora A pela interface, como no contrato de F03,
com nomes únicos.

Atalhos usados abaixo:
- `listar` = `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events`
- `comprar <evt> <cartao> [email]` = `curl -s -w " %{http_code}" -X POST $API/api/partner/events/<evt>/purchases -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"<email>","cardNumber":"<cartao>"}'`
- `consultar <tkt>` = `curl -s -w " %{http_code}" -H "X-Api-Key: $KEY" $API/api/partner/tickets/<tkt>`

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | `Gates: OK` |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F04-AC01 | C01 |
| F04-AC02 | C02 |
| F04-AC03 | C03, C04 |
| F04-AC04 | C05, C06 |
| F04-AC05 | C07 |
| CF05 (F02 → F04) | C01, C06 |
| CF06 (F03 → F04) | C08 |

## 4. Itens verificáveis

### Superfície: API de parceiros

**C01. Listagem: só à venda, com os cinco campos (R02, R05)**
- Dado um evento E criado por A (lotação 2, preço 100,00, mês que vem) ainda em rascunho,
- quando o parceiro chama `listar`,
- então E não aparece.
- E depois de A publicar E, `listar` responde `200` com um objeto de E com exatamente `id`, `name`, `startsAt` (ISO 8601 com `-03:00`, igual à data e hora informadas), `priceCents: 10000` e `availableSeats: 2`.

**C02. Compra: 202 pendente, sem esperar o gateway (R06)**
- Dado E publicado,
- quando o parceiro chama `comprar E 4000000000000004 t2@example.com`,
- então recebe `202` em menos de 1 s com `{"ticketId":"tkt_...","code":"<8 caracteres>","status":"pending"}`.
- E `listar` mostra E com `availableSeats: 1`.

**C03. Sem vaga: 409 sold_out (R07)**
- Dado um evento com lotação 1 e uma compra pela API com `4000000000000001`,
- quando o parceiro compra de novo,
- então recebe `409` com `{"error":"sold_out"}`, e o evento tem 1 ingresso no banco.

**C04. 30 compras simultâneas em lotação 5: exatamente 5 × 202 e 25 × 409 (R07)**
- Dado um evento novo com lotação 5,
- quando se executa:
  ```
  seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
    -X POST "$API/api/partner/events/<evt>/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
    -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
  ```
- então a saída é exatamente `5 202` e `25 409`, e `listar` mostra o evento com `availableSeats: 0`.
- Repetir em 3 rodadas, cada uma num evento novo: o resultado é o mesmo em todas.

**C05. Chave: 401 nas três rotas, antes de qualquer outro erro**
- Para cada rota (`GET /api/partner/events`, `POST /api/partner/events/<evt>/purchases`, `GET /api/partner/tickets/<tkt>`),
- quando chamada sem o cabeçalho `X-Api-Key` e com `X-Api-Key: errada`,
- então responde `401` com `{"error":"unauthorized"}`.
- E uma compra sem chave com corpo inválido para um evento inexistente também responde `401`.

**C06. Ordem dos erros da compra (R02)**
- Dada a chave certa,
- quando o parceiro compra com `"cardNumber":"123"`, com `"buyerEmail":"nao-e-email"`, sem `buyerEmail`, com corpo `{}` e com corpo que não é JSON (`-d 'xyz'`),
- então cada caso responde `422` com `{"error":"invalid_request"}`.
- E um corpo inválido para um evento inexistente responde `422` (o corpo vem antes do evento).
- E um corpo válido para um evento inexistente (`evt_naoexiste`) e para um evento em rascunho responde `404` com `{"error":"event_not_available"}`.

**C07. Consulta de ingresso (R08)**
- Dado o ingresso do C02 (cartão 0004) e um ingresso novo comprado pela API com `4000000000000001`,
- quando o parceiro chama `consultar` para cada um,
- então recebe `200` com exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn: false`.
- E o de 0001 está `confirmed` em até 5 s depois da compra; o de 0004 fica `pending` até pelo menos 30 s e passa a `declined` em até 40 s.
- E `consultar tkt_naoexiste` responde `404` com `{"error":"ticket_not_found"}`.

### Superfície: integração com F03

**C08. Vitrine e API disputam as mesmas vagas (R05, R06, R07)**
- Dado um evento com lotação 2,
- quando o parceiro compra 1 ingresso pela API,
- então a vitrine (`GET $WEB/`) mostra "Vagas disponíveis: 1" para o evento, e `listar` mostra `availableSeats: 1`.
- E quando a participante compra o último pela vitrine (`cartao=4000000000000001`), a compra pela API responde `409 sold_out`.
- E o ingresso da vitrine (id no `Location` da compra) é consultável em `consultar`, com `status` `pending` ou `confirmed` e o `eventId` do evento.
- E um ingresso comprado na vitrine com `cartao=4000000000000002` aparece como `declined` em `consultar` em até 5 s.
