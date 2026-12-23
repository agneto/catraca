# PRD: Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), com vitrine
pública, área do organizador, check-in na porta e uma API para parceiros que revendem
ingressos.

As regras do brief da fundadora têm identificador, de **R01** a **R13**, e cada uma é citada
em pelo menos um critério de aceite da seção 9. O texto integral das regras está no
[Apêndice A](#apêndice-a-regras-do-brief-r01-a-r13).

## Índice

1. [Sumário executivo](#1-sumário-executivo)
2. [Problema e oportunidade](#2-problema-e-oportunidade)
3. [Audiência](#3-audiência)
4. [Objetivos e métricas](#4-objetivos-e-métricas)
5. [Histórias de usuário](#5-histórias-de-usuário)
6. [Funcionalidades](#6-funcionalidades)
7. [Fora de escopo](#7-fora-de-escopo)
8. [Grafo de dependências e waves](#8-grafo-de-dependências-e-waves)
9. [Critérios de aceite](#9-critérios-de-aceite)

---

## 1. Sumário executivo

A Catraca é um produto web para quem organiza eventos pequenos venderem ingressos sem
planilha, sem caixa na porta e sem overbooking.

- O **organizador** cria o evento como rascunho e o publica quando estiver pronto.
- O **participante** compra na vitrine.
- Um **parceiro** externo vende pela API.

As duas vendas disputam as mesmas vagas. O pagamento passa por um gateway externo que
responde depois, às vezes em segundos, às vezes em mais de meio minuto. Enquanto isso, o
ingresso fica pendente e já segura a vaga. Na porta, o organizador digita o código do
ingresso e o produto diz, sem ambiguidade, se a pessoa entra. O painel do evento mostra
vendas, check-ins, vagas e receita.

**Valor central:** as regras valem quando as partes se encontram. Lotação, cancelamento,
painel e check-in contam as vendas da vitrine e da API do mesmo jeito, e nem compras
simultâneas nem respostas atrasadas do gateway furam essas regras.

## 2. Problema e oportunidade

A primeira tentativa do MVP saiu feature por feature, cada uma "pronta" na própria sessão.
Juntas, falharam em três pontos:
- evento cancelado continuava deixando gente entrar;
- o painel somava estorno como receita;
- num pico de vendas, um show de 100 lugares vendeu 112 ingressos.

A oportunidade é a mesma; o método muda:
- as features declaram o que **proveem** e o que **consomem** umas das outras;
- cada dependência tem um critério de aceite que atravessa as duas pontas;
- quem avalia nunca é quem implementou.

## 3. Audiência

| Persona | Como chega | O que espera |
|---|---|---|
| **Visitante** | sem login | ver a vitrine de eventos à venda, com data, local, preço e se ainda há vaga |
| **Participante** | cria a própria conta (nome, e-mail e senha) | comprar um ingresso em poucos passos e ver depois, em "Meus ingressos", o status e o código de cada ingresso |
| **Organizador** | conta criada pela seed; não se cadastra pelo produto | criar e operar só os próprios eventos: editar, publicar, cancelar, fazer check-in na porta e acompanhar o painel |
| **Parceiro** | sistema externo autenticado por chave (`X-Api-Key`) | listar eventos à venda, comprar um ingresso por vez e consultar o status, num contrato HTTP fixo |

Perfil de uso:
- desktop ou notebook;
- recarregar a página para ver um status novo é aceitável;
- nenhuma exigência de design.

## 4. Objetivos e métricas

| Objetivo | Métrica de sucesso |
|---|---|
| Nunca vender além da lotação | 30 compras simultâneas pela API num evento de lotação 5 resultam em exatamente 5 `202` e 25 `409`, em rodadas repetidas |
| Pagamento assíncrono sem travar a compra | a compra responde sem esperar o gateway; com o cartão final 0001 o ingresso fica confirmado em até 5 s |
| Cancelamento que vale para tudo | em até 10 s após cancelar, confirmados viram estornados e pendentes viram cancelados, e uma resposta tardia do gateway não muda nada |
| Painel confiável | cada número do painel bate com o estado dos ingressos, das duas origens de venda |
| Isolamento entre organizadores | nenhum dado de um evento aparece para outro organizador, participante ou visitante |
| Ambiente que não depende de ninguém | um comando sobe o produto com seed a partir de um clone limpo; um comando derruba; um comando roda os gates |

## 5. Histórias de usuário

**Contas e acesso (F01)**
- US01. Como visitante, quero criar uma conta de participante com nome, e-mail e senha, para poder comprar.
- US02. Como participante ou organizador, quero entrar com e-mail e senha e sair quando quiser.
- US03. Como visitante ou participante, não quero conseguir abrir a área de organizador.

**Eventos do organizador (F02)**
- US04. Como organizador, quero criar um evento com nome, data e hora, local, lotação e preço, que nasce como rascunho.
- US05. Como organizador, quero editar e publicar meus eventos numa página de gestão com endereço próprio.
- US06. Como organizador, quero ver só os meus eventos, mesmo que eu digite o endereço de um evento de outro organizador.

**Vitrine e compra (F03)**
- US07. Como visitante, quero ver a vitrine com os eventos à venda.
- US08. Como participante, quero comprar um ingresso informando o número do cartão e ser respondido na hora, sem esperar o pagamento.
- US09. Como participante, quero ver em "Meus ingressos" o evento, o status e o código de cada ingresso.
- US10. Como participante, quero ver "Ingressos esgotados" quando não houver mais vaga.
- US11. Como sistema, quero receber a resposta do gateway e confirmar ou recusar o ingresso, liberando a vaga na recusa.

**API de parceiros (F04)**
- US12. Como parceiro, quero listar os eventos à venda com as vagas disponíveis.
- US13. Como parceiro, quero comprar um ingresso para um comprador e receber o id, o código e o status pendente.
- US14. Como parceiro, quero consultar um ingresso pelo id, qualquer que seja o canal de venda.

**Check-in e painel (F05)**
- US15. Como organizador, quero digitar o código de um ingresso na porta e ver uma mensagem que diga exatamente o que fazer.
- US16. Como organizador, quero ver no painel confirmados, pendentes, check-ins, vagas disponíveis, receita e estornados.

**Cancelamento (F06)**
- US17. Como organizador, quero cancelar um evento publicado, de forma irreversível, e que os ingressos sejam estornados ou cancelados automaticamente.

## 6. Funcionalidades

Convenções desta seção:
- **Consumes** lista o que a feature usa de outra (com o ID de quem provê).
- **Provides** lista o que ela entrega para as próximas.
- Os nomes técnicos exatos (arquivos, funções, tabelas) ficam na spec de cada feature.

### F01. Contas e acesso

**Consumes:** nada (feature de fundação).

**Provides:**
- P01.1: contas com papel (`organizador` ou `participante`) e sessão por cookie; quem está logado e com qual papel, para qualquer rota.
- P01.2: proteção por papel: a área de organizador (`/organizador/...`) só abre para organizador; rotas de participante só para participante. Visitante é mandado para o login; participante na área de organizador recebe "Acesso restrito", sem nenhum dado.
- P01.3: layout das páginas com navegação (Vitrine, Meus ingressos, Área do organizador, Entrar, Sair), conforme o papel.
- P01.4: seed idempotente: organizador A, organizador B e um participante, com as credenciais do README.

**Core Scope:**
- cadastro de participante (`/cadastro`), login (`/entrar`) e logout (`/sair`);
- senhas guardadas com hash;
- seed que pode rodar de novo sem erro.

**Capabilities:**
- o e-mail é único, sem diferenciar maiúsculas;
- a senha tem no mínimo 8 caracteres;
- o nome é obrigatório.

**Experience:**
- após o cadastro, o participante já entra logado e vai para a vitrine;
- após o login, o organizador vai para a área de organizador e o participante para a vitrine.

**Error Handling:**
- credenciais inválidas: "E-mail ou senha inválidos", sem dizer qual dos dois está errado;
- e-mail já cadastrado: "Já existe uma conta com este e-mail";
- campos inválidos: mensagem por campo, mantendo o que foi digitado (exceto a senha).

### F02. Eventos do organizador

**Consumes:** P01.1 e P01.2 (organizador logado, área protegida), P01.3 (layout).

**Provides:**
- P02.1: eventos com nome, início, local, lotação, preço e status (`draft`, `published`, `cancelled`), cada um com dono.
- P02.2: página de gestão por evento, em `/organizador/eventos/{id}`, que só exibe dados ao dono. Outras features acrescentam seções a ela (painel, check-in, cancelamento).
- P02.3: a definição única de "evento à venda": publicado e não cancelado.
- P02.4: um ponto de extensão na edição do evento, em que outras features validam a mudança de lotação antes de ela ser gravada.

**Core Scope:**
- lista dos próprios eventos (`/organizador`);
- criação (sempre rascunho);
- edição;
- publicação.

**Capabilities:**
- validação de R01 ao criar e ao editar;
- publicar só a partir de rascunho;
- R13 em toda rota da área.

**Experience:**
- formulário único para criar e editar;
- a página de gestão mostra o status do evento e os botões que cabem nele.

**Error Handling:**
- campo inválido: mensagem por campo, sem gravar nada;
- evento de outro organizador ou inexistente: página "Evento não encontrado" (404), sem nenhum dado do evento.

### F03. Vitrine, compra e gateway de pagamento

**Consumes:**
- P01.1 e P01.2 (participante logado para comprar), P01.3;
- P02.1 e P02.3 (eventos à venda);
- P02.4 (para validar a lotação contra as vagas ocupadas).

**Provides:**
- P03.1: ingressos com status `pending`, `confirmed`, `declined`, `cancelled` ou `refunded`, a informação `checkedIn` à parte, o preço pago, o canal (vitrine ou parceiro) e um código único.
- P03.2: o serviço de compra, usado pela vitrine e pela API. Ele aplica R05 a R07 sob concorrência e devolve o ingresso pendente sem esperar o gateway.
- P03.3: o cálculo de vagas ocupadas e disponíveis (R05), usado pela vitrine, pela API e pelo painel.
- P03.4: o processamento da resposta do gateway, que só muda ingressos ainda pendentes.
- P03.5: o gateway simulado do brief (por final de cartão), com atraso configurável só no ambiente de testes.

**Core Scope:**
- vitrine (`/`) com os eventos à venda e as vagas disponíveis;
- compra de um ingresso pelo participante;
- "Meus ingressos" (`/meus-ingressos`);
- gateway simulado e aplicação das respostas;
- validação de lotação na edição (R03) pelo ponto de extensão P02.4.

**Capabilities:**
- cartão com exatamente 16 dígitos, validado antes de criar o ingresso;
- preço gravado no ingresso no momento da compra (R03).

**Experience:**
- a compra devolve o participante para "Meus ingressos" com o ingresso pendente;
- recarregando, ele vê o status novo;
- sem vaga, a vitrine mostra "Ingressos esgotados".

**Error Handling:**
- cartão inválido: "Número do cartão deve ter 16 dígitos", sem criar ingresso;
- sem vaga: "Ingressos esgotados";
- evento que deixou de estar à venda: "Evento indisponível".

### F04. API de parceiros

**Consumes:** P02.1 e P02.3 (eventos à venda), P03.2 (serviço de compra), P03.3 (vagas
disponíveis), P03.1 (ingressos de qualquer canal).

**Provides:**
- P04.1: as três rotas do contrato fixo do brief: `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases` e `GET /api/partner/tickets/{ticketId}`;
- P04.2: a autenticação por `X-Api-Key`, com a chave documentada no README.

**Core Scope:** o contrato do brief, campo a campo, com a ordem de erros definida nele.

**Capabilities:**
- os IDs são strings (`evt_...`, `tkt_...`);
- o preço vai em centavos (`priceCents`);
- a data vai em ISO 8601 com fuso (`startsAt`).

**Experience:** não se aplica (só máquina).

**Error Handling:**
- `401 {"error":"unauthorized"}`;
- `422 {"error":"invalid_request"}`;
- `404 {"error":"event_not_available"}`;
- `409 {"error":"sold_out"}`;
- `404 {"error":"ticket_not_found"}`.

### F05. Check-in e painel

**Consumes:** P01.2 (área protegida), P02.2 (página de gestão), P02.1 (status do evento),
P03.1 (ingressos e preço pago), P03.3 (vagas disponíveis).

**Provides:**
- P05.1: a seção de check-in na página de gestão;
- P05.2: a seção de painel na página de gestão, com os seis números de R12.

**Core Scope:**
- check-in por código, com a lista ordenada de R10;
- marca `checkedIn` só quando o resultado é "Entrada liberada";
- painel de R12.

**Capabilities:**
- o painel conta vendas da vitrine e da API sem distinção;
- a receita soma o preço pago em cada ingresso confirmado.

**Experience:**
- a mensagem do check-in aparece na própria página de gestão, logo abaixo do campo;
- o código pode ser digitado em minúsculas ou com espaços nas pontas.

**Error Handling:** cada situação de R10 tem a sua mensagem exata; nenhuma outra mensagem é
exibida.

### F06. Cancelamento de evento

**Consumes:**
- P02.1 e P02.2 (evento e página de gestão);
- P03.1 e P03.4 (ingressos e respostas tardias do gateway);
- P04.1 (a API precisa refletir o cancelamento);
- P05.1 e P05.2 (check-in e painel precisam refletir o cancelamento).

**Provides:**
- P06.1: a ação "Cancelar evento" na página de gestão, só para evento publicado;
- P06.2: o estado final do cancelamento: evento `cancelled`, sem edição nem republicação; confirmados → `refunded`, pendentes → `cancelled`, na mesma operação.

**Core Scope:** a transição irreversível e o efeito nos ingressos, em todas as superfícies (vitrine, API, check-in, painel).

**Capabilities:** a transição dos ingressos acontece na mesma transação do cancelamento,
bem antes do limite de 10 s de R11.

**Experience:** depois de cancelar, a página de gestão mostra "Evento cancelado" e não
oferece mais edição, publicação nem cancelamento.

**Error Handling:**
- cancelar rascunho ou evento já cancelado: "Só eventos publicados podem ser cancelados";
- editar ou publicar evento cancelado: recusado, com "Evento cancelado não pode ser alterado".

## 7. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual: nenhum critério avalia design.
- Cadastro de organizador pelo produto (as contas vêm da seed).
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real: recarregar a página para ver o status novo basta.
- Fuso horário configurável: o produto usa `America/Sao_Paulo` (UTC−3).
- Recuperação de senha, edição de perfil e exclusão de conta.
- Despublicar um evento (voltar a rascunho).
- Reembolso parcial, cupons, taxas e meia-entrada.

## 8. Grafo de dependências e waves

### Tabela de dependências

| Feature | Depende de | Wave | Fundação |
|---|---|---|---|
| F01. Contas e acesso | — | 1 | sim |
| F02. Eventos do organizador | F01 | 2 | não |
| F03. Vitrine, compra e gateway de pagamento | F01, F02 | 3 | não |
| F04. API de parceiros | F02, F03 | 4 | não |
| F05. Check-in e painel | F01, F02, F03 | 4 | não |
| F06. Cancelamento de evento | F02, F03, F04, F05 | 5 | não |

```mermaid
graph LR
    F01["F01 Contas e acesso"] --> F02["F02 Eventos do organizador"]
    F01 --> F03["F03 Vitrine, compra e gateway"]
    F02 --> F03
    F02 --> F04["F04 API de parceiros"]
    F03 --> F04
    F01 --> F05["F05 Check-in e painel"]
    F02 --> F05
    F03 --> F05
    F02 --> F06["F06 Cancelamento"]
    F03 --> F06
    F04 --> F06
    F05 --> F06
```

A seta vai de quem provê para quem consome. São 12 dependências; cada uma tem pelo menos um
critério cross-feature na seção 9.2.

### Foundation Features

- **F01:** cria as contas, a sessão, a proteção por papel, o layout e a seed. Todas as outras features montam as páginas sobre ela.

### Execution Waves

| Wave | Features | Modo |
|---|---|---|
| 1 | F01 | sequencial (fundação) |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | **F04 e F05** | **paralelo**, cada uma na sua branch e worktree, integradas por PR |
| 5 | F06 | sequencial; depende das quatro anteriores |

Na wave 4, F04 e F05 não dependem uma da outra: as duas só consomem F02 e F03. As duas
mexem no registro de rotas e no arquivo de estado, e o conflito de merge nesses pontos é
esperado.

## 9. Critérios de aceite

Cada critério tem ID, cita as regras do brief que verifica e é coberto por pelo menos um item
do contrato da feature (`docs/<feature>/contract.md`).

### 9.1 Por feature

**F01. Contas e acesso**
- F01-AC01: Um visitante cria uma conta de participante com nome, e-mail e senha e já fica logado; o mesmo e-mail não pode ser usado de novo.
- F01-AC02: Participante e organizadores da seed entram com as credenciais do README e saem; credenciais erradas mostram "E-mail ou senha inválidos".
- F01-AC03 (R13): Visitante que abre `/organizador` é mandado ao login; participante logado recebe "Acesso restrito" (403); em nenhum dos casos aparece dado da área.
- F01-AC04: A seed roda de novo (subir depois de derrubar) sem erro e sem duplicar contas, e as credenciais continuam valendo.

**F02. Eventos do organizador**
- F02-AC01 (R01): Criar evento com nome, início, local, lotação ≥ 1 e preço > 0 funciona; ele nasce como rascunho.
- F02-AC02 (R01): Início no passado é rejeitado ao criar e ao editar; lotação 0 e preço 0 são rejeitados.
- F02-AC03 (R02, R04): O evento tem página de gestão em `/organizador/eventos/{id}`, onde é editado e publicado; publicar muda o status para publicado.
- F02-AC04 (R13): A lista do organizador mostra só os eventos dele; a página de gestão de um evento de outro organizador responde "Evento não encontrado" (404) sem nome, números nem ingressos.
- F02-AC05 (R03): Mudar o preço de um evento publicado é aceito e passa a valer para as próximas compras.

**F03. Vitrine, compra e gateway de pagamento**
- F03-AC01 (R02): A vitrine mostra eventos publicados e não mostra rascunhos.
- F03-AC02 (R06, R08, R09): Compra pela vitrine com o cartão final 0001 nasce pendente, aparece em "Meus ingressos" com evento, status e código e fica confirmada em até 5 s.
- F03-AC03 (R05, R06, R08): Compra pendente ocupa vaga até a resposta do gateway; a recusa (finais 0002, 0004 ou outro) deixa o ingresso recusado e libera a vaga.
- F03-AC04 (R07): Sem vaga disponível, a vitrine exibe "Ingressos esgotados" e não cria ingresso.
- F03-AC05 (R07): Compras simultâneas nunca deixam as vagas ocupadas passarem da lotação.
- F03-AC06 (R03, R05): Reduzir a lotação abaixo das vagas ocupadas é rejeitado; aumentar é aceito.
- F03-AC07 (R09): Cada ingresso tem um código único de 8 caracteres.
- F03-AC08: O gateway simulado segue a tabela do brief por final de cartão, e cartão sem 16 dígitos é rejeitado antes de criar o ingresso.

**F04. API de parceiros**
- F04-AC01 (R02, R05): `GET /api/partner/events` lista só eventos publicados e não cancelados, com `id`, `name`, `startsAt`, `priceCents` e `availableSeats` igual às vagas disponíveis.
- F04-AC02 (R06): `POST .../purchases` com corpo válido responde `202` com `ticketId`, `code` e `status: "pending"`, sem esperar o gateway.
- F04-AC03 (R07): Sem vaga, a compra responde `409 {"error":"sold_out"}`; 30 compras simultâneas num evento de lotação 5 resultam em exatamente 5 `202` e 25 `409`, em rodadas repetidas.
- F04-AC04: Erros na ordem do contrato: sem chave ou chave inválida → `401 unauthorized` nas três rotas; corpo inválido (campo faltando, e-mail mal formado, cartão sem 16 dígitos) → `422 invalid_request`; evento inexistente ou em rascunho → `404 event_not_available`.
- F04-AC05 (R08): `GET /api/partner/tickets/{id}` devolve `ticketId`, `code`, `eventId`, `status` e `checkedIn`; id inexistente → `404 ticket_not_found`.

**F05. Check-in e painel**
- F05-AC01 (R10): O check-in exibe a mensagem exata de cada situação, na ordem de R10: "Ingresso inválido para este evento", "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada".
- F05-AC02 (R10): Só "Entrada liberada" marca o ingresso como utilizado; um código de outro evento é inválido para este.
- F05-AC03 (R12, R05): O painel mostra Confirmados (inclusive com check-in), Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados, de acordo com o estado dos ingressos.
- F05-AC04 (R12, R03): A receita soma o preço pago em cada ingresso confirmado, mesmo depois de uma mudança de preço.
- F05-AC05 (R13, R04): Check-in e painel só aparecem na página de gestão do dono do evento.

**F06. Cancelamento de evento**
- F06-AC01 (R11): O organizador cancela um evento publicado; o evento sai da vitrine e não pode mais ser editado, publicado nem cancelado de novo.
- F06-AC02 (R11, R05): Ao cancelar, confirmados ficam estornados e pendentes ficam cancelados em até 10 s, e as vagas disponíveis ficam zero.
- F06-AC03 (R11, R08): Uma resposta do gateway que chega depois do cancelamento não muda o status de nenhum ingresso.
- F06-AC04 (R11): Rascunho não pode ser cancelado.

### 9.2 Cross-Feature Integration

Um critério para cada dependência do grafo (seção 8), no formato *provedor → consumidor*.

- **CF01 (F01 → F02, R13):** Logado como organizador A pelo login de F01, a área de organizador de F02 mostra os eventos de A; logado como participante, a mesma área responde "Acesso restrito"; deslogado, manda ao login.
- **CF02 (F01 → F03, R06, R09):** Uma conta criada no cadastro de F01 consegue comprar na vitrine de F03, e "Meus ingressos" mostra só os ingressos dessa conta. Sem login, a vitrine não oferece compra.
- **CF03 (F02 → F03, R02):** Um evento criado em F02 só aparece na vitrine depois de publicado em F02.
- **CF04 (F02 → F03, R03):** Na edição de F02, a lotação de um evento com 2 vagas ocupadas em F03 não pode cair para 1, mas pode subir para 3. Uma mudança de preço feita em F02 vale só para as compras seguintes em F03.
- **CF05 (F02 → F04, R02):** Um evento em rascunho criado em F02 não aparece em `GET /api/partner/events` e responde `404 event_not_available` na compra. Depois de publicado em F02, aparece com `priceCents` igual ao preço em centavos.
- **CF06 (F03 → F04, R05, R06, R07):** A vitrine (F03) e a API (F04) disputam as mesmas vagas. Uma compra pela API reduz `availableSeats` e as vagas da vitrine; com a lotação esgotada por compras da vitrine, a API responde `409 sold_out`. Um ingresso comprado na vitrine pode ser consultado em `GET /api/partner/tickets/{id}`. Uma recusa do gateway (F03) aparece como `declined` na consulta da API.
- **CF07 (F01 → F05, R13):** Logado como organizador B, a página de gestão de um evento de A não mostra painel nem check-in de A; como participante ou deslogado, também não.
- **CF08 (F02 → F05, R04, R13):** Painel e check-in aparecem na página de gestão do evento (F02), no endereço `/organizador/eventos/{id}`, e só para o dono.
- **CF09 (F03 → F05, R10, R12):** Ingressos criados pela compra de F03 aparecem no painel de F05 com os números certos. Um ingresso pendente resulta em "Ingresso não confirmado"; um confirmado, em "Entrada liberada". A receita usa o preço pago gravado por F03.
- **CF10 (F02 → F06, R11):** Depois de cancelar, a página de gestão de F02 recusa edição e publicação, e o evento sai da vitrine.
- **CF11 (F03 → F06, R11, R08):** Com um ingresso confirmado e outro pendente (cartão lento) criados em F03, o cancelamento os deixa `refunded` e `cancelled` em até 10 s. Quando o gateway responde depois, o pendente continua `cancelled`.
- **CF12 (F04 → F06, R02, R11):** Depois do cancelamento, o evento some de `GET /api/partner/events`. Uma compra pela API responde `404 event_not_available`, e os ingressos aparecem como `refunded` ou `cancelled` em `GET /api/partner/tickets/{id}`.
- **CF13 (F05 → F06, R10, R12):** Depois do cancelamento:
  - no check-in de F05, um código válido do evento resulta em "Evento cancelado";
  - no painel, Estornados conta os confirmados que foram estornados;
  - Confirmados, Pendentes, Vagas disponíveis e Receita ficam zerados.

### 9.3 Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | F02-AC01, F02-AC02 |
| R02 | F02-AC03, F03-AC01, F04-AC01, CF03, CF05, CF12 |
| R03 | F02-AC05, F03-AC06, F05-AC04, CF04 |
| R04 | F02-AC03, F05-AC05, CF08 |
| R05 | F03-AC03, F03-AC06, F04-AC01, F05-AC03, F06-AC02, CF06 |
| R06 | F03-AC02, F03-AC03, F04-AC02, CF02, CF06 |
| R07 | F03-AC04, F03-AC05, F04-AC03, CF06 |
| R08 | F03-AC02, F03-AC03, F04-AC05, F06-AC03, CF06, CF11 |
| R09 | F03-AC02, F03-AC07, CF02 |
| R10 | F05-AC01, F05-AC02, CF09, CF13 |
| R11 | F06-AC01, F06-AC02, F06-AC03, F06-AC04, CF10, CF11, CF12 |
| R12 | F05-AC03, F05-AC04, CF09, CF13 |
| R13 | F01-AC03, F02-AC04, F05-AC05, CF01, CF07, CF08 |

---

## Apêndice A. Regras do brief (R01 a R13)

Resumo fiel das regras; o brief da fundadora é a fonte.

- **R01.** Evento tem nome, data e hora de início, local, lotação (inteiro ≥ 1) e preço em reais (> 0). Início no futuro, ao criar e ao editar.
- **R02.** Todo evento nasce rascunho. Só evento publicado e não cancelado aparece na vitrine e na listagem da API de parceiros e aceita compras.
- **R03.** A lotação nunca fica menor que as vagas ocupadas. Mudança de preço vale só para compras feitas depois dela.
- **R04.** Cada evento tem uma página de gestão com URL própria, onde o organizador edita, publica, cancela, faz o check-in e vê o painel.
- **R05.** Vagas ocupadas = pendentes + confirmados. Vagas disponíveis = lotação − ocupadas; em evento cancelado, zero.
- **R06.** Cada compra é de um ingresso, pelo participante na vitrine ou pelo parceiro na API. Nasce pendente, já ocupa vaga e é respondida sem esperar o gateway.
- **R07.** Sem vaga, a compra é recusada: a vitrine exibe "Ingressos esgotados" e a API responde `sold_out`. Vagas ocupadas nunca passam da lotação, nem com compras simultâneas.
- **R08.** Gateway aprovou: confirmado. Recusou: recusado, e a vaga é liberada.
- **R09.** Cada ingresso tem código único, usado no check-in. Em "Meus ingressos", o participante vê evento, status e código.
- **R10.** Check-in por código; a primeira situação verdadeira define a mensagem: código inexistente ou de outro evento → "Ingresso inválido para este evento"; evento cancelado → "Evento cancelado"; não confirmado → "Ingresso não confirmado"; já usado → "Ingresso já utilizado"; senão → "Entrada liberada".
- **R11.** O organizador cancela evento publicado, de forma irreversível: sai da vitrine e da API, não vende, não edita, não republica. Em até 10 s, confirmados → estornados e pendentes → cancelados. Resposta tardia do gateway não muda nenhum deles.
- **R12.** Painel: Confirmados (inclusive com check-in), Pendentes, Check-ins (confirmados com check-in), Vagas disponíveis (R05), Receita (soma do preço pago pelos confirmados) e Estornados.
- **R13.** Cada organizador só vê e opera os próprios eventos, inclusive pelo endereço direto. Participante e visitante não acessam a área de organizador.

**Status do ingresso:**

| Valor na API | Rótulo na interface | Quando |
|---|---|---|
| `pending` | pendente | aguardando a resposta do gateway |
| `confirmed` | confirmado | o gateway aprovou |
| `declined` | recusado | o gateway recusou |
| `cancelled` | cancelado | estava pendente quando o evento foi cancelado |
| `refunded` | estornado | estava confirmado quando o evento foi cancelado |

O check-in não é status: é a informação `checkedIn`.
