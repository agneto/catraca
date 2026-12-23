# Contrato: F06. Cancelamento de evento

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado, com a seed e o gateway nos atrasos do brief | `./scripts/up.sh` sem erro; `curl -s $WEB/health` → `{"status":"ok"}`; `docker compose logs app` mostra "gateway simulado ligado (atrasos do brief)" |
| Sessões | organizadora A, organizador B e participante da seed (`POST $WEB/entrar`, credenciais no README) |
| Chave de parceiro | `KEY` = a chave da seção Credenciais do README |
| Acesso ao banco, só para conferir | `docker compose exec -T db psql -U catraca -tAc "<consulta>"` |

Variáveis: `WEB=API=http://localhost:3000`. Eventos criados e publicados por A pela interface,
com nomes únicos.

Atalhos (como no contrato de F04):
- `listar` = `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events`
- `comprar <evt> <cartao>` = `curl -s -w " %{http_code}" -X POST $API/api/partner/events/<evt>/purchases -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"f06@example.com","cardNumber":"<cartao>"}'`
- `consultar <tkt>` = `curl -s -H "X-Api-Key: $KEY" $API/api/partner/tickets/<tkt>`
- `cancelar <evt>` = `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" -b a.txt -X POST $WEB/organizador/eventos/<evt>/cancelar`

Painel e check-in como no contrato de F05: números em `data-painel`, mensagem do check-in em
`data-resultado-check-in` (`POST $WEB/organizador/eventos/{id}/check-in` com `codigo=...`).

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | `Gates: OK` |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F06-AC01 | C01 |
| F06-AC02 | C03, C05 |
| F06-AC03 | C03, C05 |
| F06-AC04 | C02 |
| CF10 (F02 → F06) | C01 |
| CF11 (F03 → F06) | C05 |
| CF12 (F04 → F06) | C03 |
| CF13 (F05 → F06) | C04 |

## 4. Itens verificáveis

### Superfície: página de gestão

**C01. Cancelar um publicado: sai da vitrine e fica só de leitura (R11)**
- Dado um evento E publicado por A, visível em `GET $WEB/`,
- quando A executa `cancelar E`,
- então recebe `303` para `/organizador/eventos/{E}`, e a página mostra "Evento cancelado", sem formulário de edição e sem os botões "Publicar evento" e "Cancelar evento".
- E `GET $WEB/` não mostra mais E.
- E editar E (`POST /organizador/eventos/{E}` com o formulário completo) e publicar E respondem `409` com "Evento cancelado não pode ser alterado", sem mudar o evento.
- E `cancelar E` de novo responde `409` com "Só eventos publicados podem ser cancelados".

**C02. Rascunho não pode ser cancelado (R11)**
- Dado um evento de A em rascunho,
- quando A executa `cancelar`,
- então recebe `409` com "Só eventos publicados podem ser cancelados", e o evento continua rascunho (a página mostra "Rascunho" e o botão "Publicar evento").

### Superfície: API de parceiros e gateway

**C03. Ingressos da API: estornado e cancelado em até 10 s; resposta tardia não muda (R11, R08, R02)**
- Dado um evento E3 de A (lotação 5, preço 50,00) publicado,
- e duas compras pela API: `comprar E3 4000000000000003` (T5) e, logo depois, `comprar E3 4000000000000001` (T6, anote o `code` como C6),
- quando T6 fica `confirmed` (`consultar`) e A executa `cancelar E3` antes de completar 30 s da compra de T5,
- então:
  - `listar` não mostra E3;
  - `comprar E3 4000000000000001` responde `404` com `{"error":"event_not_available"}`;
  - em até 10 s do cancelamento, `consultar T6` mostra `refunded` e `consultar T5` mostra `cancelled`.
- E passados 45 s da compra de T5, `consultar T5` continua `cancelled`.

### Superfície: check-in e painel

**C04. Check-in e painel depois do cancelamento (R10, R12)**
- Dado E3 cancelado no C03,
- quando A faz check-in de C6 na página de E3,
- então a mensagem é "Evento cancelado".
- E o painel de E3 mostra: Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita "R$ 0,00", Estornados 1.

### Superfície: vitrine e "Meus ingressos"

**C05. Ingressos da vitrine: estornado e cancelado; resposta tardia não muda (R11, R08)**
- Dado um evento E4 de A (lotação 5) publicado, e duas compras da participante pela vitrine: uma com `cartao=4000000000000001` (esperar "confirmado") e outra com `cartao=4000000000000004` (ainda "pendente"),
- quando A executa `cancelar E4`,
- então, em até 10 s, "Meus ingressos" mostra o primeiro como "estornado" e o segundo como "cancelado".
- E passados 45 s da segunda compra, ele continua "cancelado" (`select status from tickets where event_id = '<E4>'` → `refunded` e `cancelled`).

### Superfície: acesso

**C06. Só o dono cancela (R13)**
- Dado um evento E5 publicado por A,
- quando o organizador B executa `cancelar E5` com a sessão dele,
- então recebe `404` sem o nome de E5, e E5 continua publicado e na vitrine.
- E a participante recebe `403`, e o visitante `303` para `/entrar?voltar=...`, sem cancelar o evento.
