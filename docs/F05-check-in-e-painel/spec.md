# Spec: F05. Check-in e painel

**Complexidade:** simple.

## 1. Visão técnica

**O que:** duas seções novas na página de gestão de cada evento (P02.2):
- **painel:** os seis números de R12;
- **check-in:** um campo para o código, com a mensagem de R10 logo abaixo.

**Por que:** é o que o organizador usa no dia do evento: saber quanto vendeu e liberar a entrada.
As duas seções se encaixam na página de F02 pelo ponto de extensão, sem mexer nela, e só existem
para o dono do evento, porque a página de gestão já responde 404 para os outros (R13).

**Escopo:**
- **Incluído:**
  - a seção `painel` (ordem 20) e a seção `check-in` (ordem 30);
  - `POST /organizador/eventos/{id}/check-in`;
  - a marcação de `checked_in` no ingresso, só em "Entrada liberada".
- **Consumes:**
  - P01.2 (o prefixo `/organizador` já chega protegido: só organizador entra);
  - P02.1 (`Evento`, `status`);
  - P02.2 (`ExtensoesDeEventos.adicionarSecao()`, `responderPaginaDeGestao()` com `resultados`, `buscarEventoDoOrganizador()` e `responderEventoNaoEncontrado()` para as ações das seções);
  - P02.4 (`travarEvento()`, para serializar o check-in com o cancelamento de F06);
  - P03.1 (`buscarIngressoPorCodigo()`, a tabela `tickets` com `status`, `checked_in` e `price_cents`);
  - P03.3 (`calcularVagas()`).
- **Provides:**
  - P05.1: a seção de check-in e `fazerCheckIn()` em `src/portaria/checkin.ts`;
  - P05.2: a seção de painel e `calcularPainel()` em `src/portaria/painel.ts`.
- **Fora:** check-in desfeito, leitura de QR code, lista de presença (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `src/portaria/repositorio.ts` | contagens do painel e a marcação atômica do check-in |
| `src/portaria/checkin.ts` | R10: a ordem das situações e a mensagem de cada uma |
| `src/portaria/painel.ts` | R12: os seis números |
| `src/portaria/paginas.ts` | HTML das duas seções |
| `src/portaria/rotas.ts` | `registrarPortaria()`: registra as seções e a rota do check-in |

O ponto de composição (`src/app.ts`) já chama `registrarPortaria(app, { db, extensoes })` desde a
preparação da wave 4.

```mermaid
graph TD
    O[Organizador dono] --> G["P02.2 página de gestão"]
    G --> PA["seção painel (ordem 20)"]
    G --> CI["seção check-in (ordem 30)"]
    O -->|POST check-in| R["rotas.ts"]
    R --> B["P02.2 buscarEventoDoOrganizador (404 para os outros)"]
    R --> F["checkin.ts: trava o evento, aplica R10"]
    F --> T["UPDATE tickets ... WHERE status = 'confirmed' AND NOT checked_in"]
    PA --> C["contagens por status + P03.3 calcularVagas"]
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| Ordem de R10 | código inexistente ou de outro evento → evento cancelado → não confirmado → já utilizado → liberada | — | código de outro evento nunca revela nada desse evento |
| Dois check-ins ao mesmo tempo | evento travado (`FOR UPDATE`) e `UPDATE ... WHERE status = 'confirmed' AND NOT checked_in`; quem não marcar recebe "Ingresso já utilizado" | ler e depois gravar | só um "Entrada liberada" por ingresso |
| Resposta do check-in | `200` com a página de gestão inteira e a mensagem na seção de check-in | redirect com a mensagem na URL | a mensagem aparece logo abaixo do campo, sem estado extra |
| Código digitado | maiúsculas, sem espaços nas pontas | exigir o formato exato | "  nzxlxu68 " vale como "NZXLXU68" |
| Receita | soma de `price_cents` dos ingressos `confirmed` (com ou sem check-in) | preço atual × quantidade | mudança de preço não reescreve o passado (R03, R12) |

## 4. Componentes

**Seção `painel` (ordem 20):** uma tabela com seis linhas, cada número num elemento com
`data-painel`:

| Rótulo | `data-painel` | Definição (R12) |
|---|---|---|
| Confirmados | `confirmados` | `confirmed`, com ou sem check-in |
| Pendentes | `pendentes` | `pending` |
| Check-ins | `check-ins` | `confirmed` com `checked_in` |
| Vagas disponíveis | `vagas-disponiveis` | R05 (zero em evento cancelado) |
| Receita | `receita` | soma do preço pago pelos `confirmed`, como "R$ 350,00" |
| Estornados | `estornados` | `refunded` |

**Seção `check-in` (ordem 30):** formulário com o campo `codigo` e o botão "Fazer check-in". O
resultado aparece logo abaixo, num elemento com `data-resultado-check-in`.

**Rota:**

| Método e caminho | Faz |
|---|---|
| `POST /organizador/eventos/{id}/check-in` | evento do dono (senão 404 sem dados); aplica R10; `200` com a página de gestão e a mensagem |

## 5. Contratos HTTP

| Situação (R10, primeira verdadeira) | Mensagem |
|---|---|
| código vazio, inexistente ou de outro evento | "Ingresso inválido para este evento" |
| evento cancelado | "Evento cancelado" |
| ingresso não confirmado (pendente, recusado, cancelado ou estornado) | "Ingresso não confirmado" |
| ingresso já com check-in | "Ingresso já utilizado" |
| senão (marca o check-in) | "Entrada liberada" |

| Situação de acesso | Status |
|---|---|
| Evento de outro organizador ou inexistente | 404 "Evento não encontrado" (F02) |
| Participante | 403 (F01) |
| Visitante | 303 para o login (F01) |

## 6. Modelo de dados

Nenhuma tabela nova. O check-in grava `checked_in = true` e `checked_in_at = now()` em `tickets`
(colunas criadas por F03 para esta feature).

## 7. Estratégia de testes

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/portaria/checkin.test.ts` | cada mensagem de R10 com o seu caso; a ordem (código de outro evento, evento cancelado antes de não confirmado); só "Entrada liberada" marca; minúsculas e espaços; dois check-ins simultâneos do mesmo código dão um "Entrada liberada" | F05-AC01, F05-AC02 |
| `tests/portaria/painel.test.ts` | os seis números com ingressos em cada status, dos dois canais (vitrine e P03.2 com canal de parceiro, já que F04 corre em paralelo); Check-ins conta só confirmados com check-in; receita com preço mudado | F05-AC03, F05-AC04 |
| `tests/portaria/acesso.test.ts` | painel e check-in só na página do dono; outro organizador, participante e visitante não veem nem fazem check-in | F05-AC05, **CF07**, **CF08** |
| `tests/portaria/integracao.test.ts` | ingressos comprados pela vitrine de F03 entram no painel; pendente → "Ingresso não confirmado"; confirmado → "Entrada liberada"; receita usa o preço gravado por F03 | **CF09** |

**CF07, CF08 e CF09** são cobertos aqui, pela consumidora, como manda a regra de ouro.
