# Contrato: F03. Vitrine, compra e gateway de pagamento

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado, com a seed, **sem** `GATEWAY_DELAY_SCALE` | `./scripts/up.sh` sem erro; `curl -s $WEB/health` → `{"status":"ok"}`; o log mostra "gateway simulado ligado (atrasos do brief)" (`docker compose logs app`) |
| Sessão da organizadora A | `curl -c a.txt -d "email=organizadora.a@catraca.dev&senha=catraca-org-a" $WEB/entrar` |
| Sessão da participante da seed | `curl -c p.txt -d "email=participante@catraca.dev&senha=catraca-participante" $WEB/entrar` |
| Acesso ao banco, só para conferir | `docker compose exec -T db psql -U catraca -tAc "<consulta>"` |

Variáveis: `WEB=http://localhost:3000`. Datas no formato `AAAA-MM-DDTHH:MM`, horário de São
Paulo; "mês que vem" = qualquer data a 20 ou mais dias de hoje.

**Montagem dos eventos:** cada item usa um evento novo, com nome único (por exemplo, com sufixo de
horário), criado e publicado pela organizadora A:
1. `POST /organizador/eventos` com `nome=<nome>&local=Bar&inicio=<mês que vem>T21:00&lotacao=<N>&preco=100,00`;
2. o `Location` traz o id `evt_...`;
3. `POST /organizador/eventos/{id}/publicar`.

**Status de um ingresso:** "Meus ingressos" (`GET /meus-ingressos`) tem uma linha por ingresso,
com `id="tkt_..."`. A linha mostra o evento, a data, o status ("pendente", "confirmado" ou
"recusado") e o código. O id do ingresso vem no `Location` da compra:
`/meus-ingressos?compra=tkt_...`.

**Cartões do gateway simulado (brief):**

| Final | Resposta | Atraso |
|---|---|---|
| 0001 | aprova | 2–5 s |
| 0002 | recusa | 2–5 s |
| 0003 | aprova | 30–40 s |
| 0004 | recusa | 30–40 s |
| outro | recusa | 2–5 s |

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | `Gates: OK` |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F03-AC01 | C01 |
| F03-AC02 | C02 |
| F03-AC03 | C03 |
| F03-AC04 | C04 |
| F03-AC05 | C05 |
| F03-AC06 | C06 |
| F03-AC07 | C07 |
| F03-AC08 | C08 |
| CF02 (F01 → F03) | C09 |
| CF03 (F02 → F03) | C01 |
| CF04 (F02 → F03) | C06 |

## 4. Itens verificáveis

### Superfície: vitrine e "Meus ingressos"

**C01. Só evento publicado aparece na vitrine (R02)**
- Dado um evento criado por A com lotação 2 e ainda em rascunho,
- quando um visitante (sem cookie) abre `GET /`,
- então o nome do evento não aparece.
- E depois de A publicar, `GET /` mostra o nome, o preço "R$ 100,00" e "Vagas disponíveis: 2".

**C02. Compra pela vitrine: pendente na hora, confirmada em até 5 s (R06, R08, R09)**
- Dado um evento publicado com lotação 3,
- quando a participante envia `POST /eventos/{id}/comprar` com `cartao=4000000000000001`,
- então recebe `303` para `/meus-ingressos?compra=tkt_...` em menos de 1 s, sem esperar o gateway.
- E "Meus ingressos" mostra a linha do ingresso com o nome do evento, "pendente" e um código de 8 caracteres.
- E, recarregando, a linha passa a "confirmado" em até 5 s depois da compra, e não antes de 2 s.

**C03. Pendente ocupa vaga; recusa libera (R05, R06, R08)**
- Dado um evento publicado com lotação 1,
- quando a participante compra com `cartao=4000000000000004`,
- então, logo depois, o cartão do evento na vitrine mostra "Ingressos esgotados", e a linha em "Meus ingressos" está "pendente".
- E entre 30 e 40 s depois da compra a linha passa a "recusado", e a vitrine volta a mostrar "Vagas disponíveis: 1" para o evento.
- E, num evento com lotação 5, compras com `cartao=4000000000000002` e `cartao=4000000000009999` ficam "recusado" em até 5 s.

**C04. Sem vaga: "Ingressos esgotados" e nenhum ingresso novo (R07)**
- Dado um evento publicado com lotação 1 e uma compra com `cartao=4000000000000001`,
- quando a participante abre `GET /`,
- então o cartão do evento mostra "Ingressos esgotados" e não mostra o botão "Comprar ingresso".
- E uma nova `POST /eventos/{id}/comprar` responde `409` com "Ingressos esgotados", e "Meus ingressos" continua com um só ingresso desse evento.

**C05. Compras simultâneas nunca passam da lotação (R07)**
- Dado um evento publicado com lotação 5,
- quando 30 compras com `cartao=4000000000000001` são disparadas ao mesmo tempo:
  `seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -b p.txt -d "cartao=4000000000000001" $WEB/eventos/{id}/comprar | sort | uniq -c`,
- então o resultado é exatamente `5 303` e `25 409`.
- E o banco tem 5 ingressos do evento (`select count(*) from tickets where event_id = '<id>'`).
- Repetir em 3 rodadas, cada uma num evento novo: o resultado é o mesmo em todas.

**C06. Lotação contra vagas ocupadas e preço novo só para as compras seguintes (R03, R05)**
- Dado um evento publicado com lotação 2 e duas compras com `cartao=4000000000000003` (ficam pendentes por 30 s ou mais),
- quando A envia, logo em seguida, `POST /organizador/eventos/{id}` com o formulário completo (`nome`, `local`, `inicio`, `lotacao=1`, `preco=100,00`),
- então recebe `422` com "A lotação não pode ficar menor que as vagas ocupadas (2)", e a lotação continua 2.
- E o mesmo formulário com `lotacao=3` responde `303`, e a página de gestão mostra lotação 3.
- E, num evento com lotação 5 e preço 100,00:
  1. uma compra com `cartao=4000000000000001`;
  2. a edição do preço para `150,00` (formulário completo, `303`);
  3. outra compra.

  Os dois ingressos têm `price_cents` 10000 e 15000, nessa ordem (`select price_cents from tickets where event_id = '<id>' order by created_at`).

**C07. Código único de 8 caracteres (R09)**
- Dado o banco depois dos itens anteriores,
- quando se consulta `select count(*), count(distinct code), min(length(code)), max(length(code)) from tickets`,
- então os dois primeiros números são iguais e os dois últimos são 8.
- E os códigos exibidos em "Meus ingressos" casam com `^[A-Z2-9]{8}$`.

**C08. Tabela do gateway e cartão inválido (R06, R08)**
- Dado um evento publicado com lotação 5,
- quando a participante envia `cartao=123`, `cartao=40000000000000011` (17 dígitos) e `cartao=abcdabcdabcdabcd`,
- então cada um responde `422` com "Número do cartão deve ter 16 dígitos", e o evento continua com 0 ingressos no banco.
- E uma compra com `cartao=4000000000000003` fica "pendente" por pelo menos 30 s e passa a "confirmado" em até 40 s depois da compra.

### Superfície: integração com F01

**C09. Conta nova compra e vê só os seus; visitante e organizador não compram (R06, R09)**
- Dada uma conta nova criada em `POST /cadastro` (e-mail único) e um evento publicado,
- quando ela compra com `cartao=4000000000000001`,
- então o seu "Meus ingressos" mostra só esse ingresso, e o "Meus ingressos" da participante da seed não o mostra.
- E para um visitante, `GET /` não tem formulário com `action="/eventos/`; `POST /eventos/{id}/comprar` responde `303` para `/entrar?voltar=...`; `GET /meus-ingressos` responde `303` para o login.
- E para a organizadora A, `POST /eventos/{id}/comprar` responde `403`.
