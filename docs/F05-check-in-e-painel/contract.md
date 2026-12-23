# Contrato: F05. Check-in e painel

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado, com a seed e o gateway nos atrasos do brief | `./scripts/up.sh` sem erro (numa worktree, com `CATRACA_PORT` e `COMPOSE_PROJECT_NAME` próprios); `curl -s $WEB/health` → `{"status":"ok"}` |
| Sessões | organizadora A, organizador B e participante da seed, como nos contratos de F02 e F03 (`POST $WEB/entrar`) |
| Acesso ao banco, só para conferir ou para simular o cancelamento | `docker compose exec -T db psql -U catraca -tAc "<consulta>"` |

Variáveis: `WEB=http://localhost:3000` (ou a porta da worktree). Eventos criados e publicados
por A pela interface, com nomes únicos; ingressos comprados pela participante na vitrine
(`POST $WEB/eventos/{id}/comprar` com `cartao=...`), com o código lido em "Meus ingressos" ou no
banco.

**Leitura do painel:** na página de gestão (`GET $WEB/organizador/eventos/{id}`), cada número
está num elemento com `data-painel` (`confirmados`, `pendentes`, `check-ins`,
`vagas-disponiveis`, `receita`, `estornados`), ao lado do rótulo.

**Check-in:** `POST $WEB/organizador/eventos/{id}/check-in` com `codigo=<código>`. A resposta é
`200` com a página de gestão, e a mensagem está no elemento com `data-resultado-check-in`.

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | `Gates: OK` |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F05-AC01 | C01, C02 |
| F05-AC02 | C01, C03 |
| F05-AC03 | C04 |
| F05-AC04 | C05 |
| F05-AC05 | C06 |
| CF07 (F01 → F05) | C06 |
| CF08 (F02 → F05) | C06 |
| CF09 (F03 → F05) | C01, C04, C05 |

## 4. Itens verificáveis

### Superfície: página de gestão do organizador

**C01. Check-in: as mensagens de R10 (R10)**
- Dado um evento E1 de A (lotação 3) com dois ingressos comprados na vitrine:
  - C1 com `4000000000000001`, já confirmado (esperar até 5 s);
  - C2 com `4000000000000004`, ainda pendente;
- quando A faz check-in de C1, de C1 de novo, de C2 e de `ZZZZZZZZ`,
- então as mensagens são, nessa ordem: "Entrada liberada", "Ingresso já utilizado", "Ingresso não confirmado" e "Ingresso inválido para este evento".
- E C1 digitado em minúsculas e com espaços nas pontas (`codigo=%20%20<c1 minúsculo>%20`) responde "Ingresso já utilizado" (foi reconhecido).

**C02. Check-in em evento cancelado (R10)**
- Dado um evento E3 de A com um ingresso confirmado C3,
- e o evento cancelado no banco, simulando F06, que ainda não existe:
  `update events set status = 'cancelled', cancelled_at = now() where id = '<E3>'`,
- quando A faz check-in de C3,
- então a mensagem é "Evento cancelado".
- E um código inexistente nesse evento continua "Ingresso inválido para este evento" (a primeira situação verdadeira vence).

**C03. Só "Entrada liberada" marca; código de outro evento é inválido (R10)**
- Dado E1 do C01 e um evento E2 de A com um ingresso confirmado C4,
- quando A faz check-in de C4 na página de E1,
- então a mensagem é "Ingresso inválido para este evento".
- E, depois, o check-in de C4 em E2 é "Entrada liberada" (não foi marcado antes).
- E no banco só C1 e C4 têm `checked_in = true` (C2 continua `false`).

**C04. Painel com os seis números (R12, R05)**
- Dado um evento E4 de A com lotação 5 e quatro ingressos comprados na vitrine:
  - dois com `4000000000000001` (um deles com check-in feito);
  - um com `4000000000000003`, ainda pendente;
  - um com `4000000000000002`, já recusado (esperar até 5 s);
- quando A abre a página de gestão de E4,
- então o painel mostra: Confirmados 2, Pendentes 1, Check-ins 1, Vagas disponíveis 2, Receita "R$ 200,00", Estornados 0.

**C05. Receita com o preço pago (R12, R03)**
- Dado um evento E5 de A com lotação 5 e preço 100,00, com uma compra confirmada (`0001`),
- quando A muda o preço para 150,00 (formulário completo) e a participante compra outro (`0001`, esperar a confirmação),
- então o painel mostra Confirmados 2 e Receita "R$ 250,00".

**C06. Painel e check-in só para o dono (R13, R04)**
- Dado E1 de A,
- quando o organizador B abre `GET /organizador/eventos/{E1}` e envia `POST /organizador/eventos/{E1}/check-in` com um código válido de E1,
- então as duas respostas são `404` sem nome, números do painel, códigos ou mensagens de check-in de E1, e o ingresso não é marcado.
- E a participante da seed recebe `403` e o visitante `303` para o login nas mesmas duas chamadas.
- E na página de gestão de E1, aberta por A, o painel e o check-in aparecem depois da seção de dados do evento.
