# Contrato: F02. Eventos do organizador

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado, com a seed | `./scripts/up.sh` sem erro; `curl -s $WEB/health` → `{"status":"ok"}` |
| Sessões dos organizadores A e B | `curl -c a.txt -d "email=organizadora.a@catraca.dev&senha=catraca-org-a" $WEB/entrar` (B: `organizador.b@catraca.dev` / `catraca-org-b`) |

Variáveis: `WEB=http://localhost:3000`. Datas no formato `AAAA-MM-DDTHH:MM`, horário de São
Paulo. "Mês que vem" = qualquer data a 20 ou mais dias de hoje; "ontem" = hoje menos 1 dia.

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | `Gates: OK` |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F02-AC01 | C01 |
| F02-AC02 | C02, C03 |
| F02-AC03 | C04, C05 |
| F02-AC04 | C06, C07 |
| F02-AC05 | C08 |
| CF01 (F01 → F02) | C09 |

## 4. Itens verificáveis

### Superfície: interface web do organizador

**C01. Criar evento: nasce rascunho (R01)**
- Dado o organizador A logado,
- quando envia `POST /organizador/eventos` com `nome=E1&local=Bar do Porão&inicio=<mês que vem>T21:00&lotacao=2&preco=100,00`,
- então recebe `303` para `/organizador/eventos/evt_...?aviso=criado`. A página de gestão (`200`) mostra o nome, "Rascunho" e o botão "Publicar evento". A lista `/organizador` mostra E1.

**C02. Data de início no passado é rejeitada ao criar (R01)**
- Dado o organizador A,
- quando cria um evento com o início de ontem,
- então recebe `422` com "A data de início precisa estar no futuro", e a lista não ganha evento novo.

**C03. Outras violações de R01, ao criar e ao editar**
- Dado o organizador A,
- quando cria com `lotacao=0`, com `preco=0` e com nome vazio,
- então cada caso responde `422` com a mensagem do campo ("A lotação deve ser um número inteiro de pelo menos 1", "O preço deve ser maior que zero", "Informe o nome do evento").
- E editar E1 (`POST /organizador/eventos/{id}`) com início de ontem responde `422` com "A data de início precisa estar no futuro", sem alterar o evento.

**C04. Página de gestão com URL própria; editar (R04)**
- Dado E1 de A,
- quando A envia `POST /organizador/eventos/{id}` com outro nome e lotação 3,
- então recebe `303` para `/organizador/eventos/{id}?aviso=salvo`, e a página mostra o nome novo e a lotação 3.

**C05. Publicar (R02)**
- Dado E1 em rascunho,
- quando A envia `POST /organizador/eventos/{id}/publicar`,
- então recebe `303`; a página mostra "Publicado" e não mostra mais "Publicar evento".
- E publicar de novo responde `409` com "O evento já está publicado".

**C06. A lista mostra só os próprios eventos (R13)**
- Dado que A tem E1 e B criou E2,
- quando cada um abre `/organizador`,
- então A vê E1 e não vê E2; B vê E2 e não vê E1.

**C07. Endereço direto de evento de outro organizador (R13)**
- Dado o endereço da página de gestão de E1 (de A),
- quando B abre esse endereço, e quando B envia POST de edição e de publicação para ele,
- então as três respostas são `404` com "Evento não encontrado", sem o nome, o local, a lotação ou o preço de E1, e E1 continua igual.

**C08. Mudar o preço de evento publicado (R03)**
- Dado E1 publicado a R$ 100,00,
- quando A edita o preço para `150,00`,
- então recebe `303`, e a página mostra o preço 150,00.
- (Que o preço novo vale só para compras seguintes é verificado em F03, CF04.)

**C09. CF01: a área de organizador de F02 sobre a proteção de F01**
- Dados o organizador A logado pelo login de F01, o participante da seed logado e um visitante sem cookies,
- quando cada um abre `/organizador` e a página de gestão de E1,
- então:
  - A vê a lista e a página de E1;
  - o participante recebe `403` "Acesso restrito", sem dados de E1;
  - o visitante recebe `303` para `/entrar?voltar=...`, sem dados de E1;
  - `POST /organizador/eventos` feito pelo participante também responde `403`.
