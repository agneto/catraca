# Spec: F02. Eventos do organizador

**Complexidade:** simple.

## 1. Visão técnica

**O que:**
- eventos com dono;
- a lista do organizador;
- criação (sempre em rascunho), edição e publicação;
- a página de gestão de cada evento, com endereço próprio.

Também entram:
- dois pontos de extensão: seções da página de gestão e validação da nova lotação;
- as consultas que as outras features usam para saber o que está à venda e para travar um evento.

**Por que:** tudo o que se vende, se confere na porta ou se cancela é um evento. Os pontos de
extensão existem para que F03, F05 e F06 se encaixem na página e na edição sem reescrever F02,
e para que a regra de lotação (R03) seja validada dentro da mesma transação que trava o evento.

**Escopo:**
- **Incluído:**
  - `/organizador` (substitui a página provisória de F01);
  - `/organizador/eventos/novo`, `/organizador/eventos/{id}` e `/organizador/eventos/{id}/publicar`;
  - a validação de R01;
  - o estado terminal `cancelled` como somente leitura (F06 faz a transição).
- **Consumes:**
  - P01.1 (`request.usuario`);
  - P01.2 (o prefixo `/organizador` já chega protegido: só organizador entra);
  - P01.3 (`pagina()`).
- **Provides:**
  - P02.1: tipo `Evento` e `StatusDoEvento` em `src/eventos/tipos.ts`;
  - P02.2: `responderPaginaDeGestao()` e `ExtensoesDeEventos.adicionarSecao()`; para as ações das seções (check-in, cancelamento), `buscarEventoDoOrganizador()` e `responderEventoNaoEncontrado()`, que garantem o 404 sem dados para quem não é o dono;
  - P02.3: `estaAVenda()`, `listarEventosAVenda()` e `buscarEvento()`;
  - P02.4: `ExtensoesDeEventos.adicionarValidadorDeLotacao()` e `travarEvento()`.
- **Fora:** despublicar e excluir evento (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `migrations/002_eventos.sql` | tabela `events` |
| `src/shared/datas.ts` | horário de São Paulo (UTC−3): ler o input `datetime-local`, formatar, ISO com fuso |
| `src/shared/dinheiro.ts` | reais ↔ centavos, formato "R$ 1.234,56" |
| `src/eventos/tipos.ts` | `Evento`, rótulos de status, `estaAVenda`, `podeSerAlterado` |
| `src/eventos/repositorio.ts` | SQL de eventos, sempre filtrando pelo dono na área do organizador |
| `src/eventos/validacao.ts` | R01 e os limites dos campos |
| `src/eventos/extensoes.ts` | `ExtensoesDeEventos`: seções e validadores de lotação |
| `src/eventos/gestao.ts` | monta a página de gestão (dados + seções registradas) |
| `src/eventos/paginas.ts` | HTML da lista, do formulário e da seção de dados |
| `src/eventos/rotas.ts` | rotas da área do organizador |
| `src/app.ts` | cria `ExtensoesDeEventos`, registra as rotas e desliga a página provisória de `/organizador` |

```mermaid
graph TD
    O[Organizador] --> R["src/eventos/rotas.ts"]
    R --> V["validacao.ts (R01)"]
    R --> T["travarEvento: SELECT ... FOR UPDATE"]
    R --> X["ExtensoesDeEventos"]
    X --> VL["validadores de lotação (F03)"]
    X --> S["seções da gestão (F05, F06)"]
    R --> G["gestao.ts"]
    G --> S
    T --> DB[(PostgreSQL)]
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| Fuso | horário de São Paulo fixo em UTC−3; o banco guarda `timestamptz` | depender do fuso do servidor | sem horário de verão (o Brasil não tem desde 2019); fuso configurável fica fora do escopo |
| Dinheiro | inteiro em centavos (`price_cents`) | `numeric` | conversão na borda (formulário e exibição) |
| Escrita em evento | `SELECT ... FOR UPDATE` na transação, antes de validar e gravar | otimista com versão | escritas no mesmo evento esperam umas às outras; é o que dá a F03 a garantia de R07 |
| Extensões | objeto `ExtensoesDeEventos` criado no ponto de composição e passado às features | registro global | cada app de teste tem as suas extensões; nada vaza entre testes |
| Evento de outro dono | 404 "Evento não encontrado", igual a inexistente | 403 | não revela que o id existe (R13) |
| Cancelado | F02 já trata `cancelled` como somente leitura (409 "Evento cancelado não pode ser alterado") | deixar para F06 | a regra mora com o dono do estado; F06 só faz a transição |

## 4. Componentes

**Rotas (todas sob `/organizador`, protegidas por F01):**

| Método e caminho | Faz |
|---|---|
| `GET /organizador` | lista os eventos do organizador logado (nome, início, status, lotação, preço) |
| `GET /organizador/eventos/novo` | formulário |
| `POST /organizador/eventos` | valida R01, cria em rascunho, `303 → /organizador/eventos/{id}?aviso=criado` |
| `GET /organizador/eventos/{id}` | página de gestão; 404 se não for do organizador |
| `POST /organizador/eventos/{id}` | edita; trava o evento; R01; validadores de lotação se a lotação mudou; `303 ?aviso=salvo` |
| `POST /organizador/eventos/{id}/publicar` | rascunho → publicado; `303 ?aviso=publicado` |

**Página de gestão (P02.2):**
- **Cabeçalho:** nome do evento e status ("Rascunho", "Publicado" ou "Cancelado").
- **Seção `dados` (ordem 10):**
  - formulário de edição;
  - botão "Publicar evento" só em rascunho;
  - em cancelado, só "Evento cancelado" e os dados, sem formulários.
- **Seções registradas por outras features:** vêm depois, por ordem. Cada seção recebe o evento e,
  se houver, o resultado de uma ação dela (por exemplo, a mensagem do check-in).

## 5. Contratos HTTP

| Situação | Status | Mensagem |
|---|---|---|
| Nome vazio / acima de 120 | 422 | "Informe o nome do evento" / "O nome pode ter até 120 caracteres" |
| Local vazio | 422 | "Informe o local" |
| Início ausente ou mal formado | 422 | "Informe a data e a hora de início" |
| Início no passado (criar ou editar) | 422 | "A data de início precisa estar no futuro" |
| Lotação não inteira ou menor que 1 | 422 | "A lotação deve ser um número inteiro de pelo menos 1" |
| Preço ilegível | 422 | "Informe o preço em reais, por exemplo 100,00" |
| Preço zero | 422 | "O preço deve ser maior que zero" |
| Validador de lotação recusou | 422 | mensagem do validador, no campo lotação |
| Editar ou publicar cancelado | 409 | "Evento cancelado não pode ser alterado" |
| Publicar já publicado | 409 | "O evento já está publicado" |
| Evento de outro organizador ou inexistente | 404 | "Evento não encontrado" |

**Entrada:**
- **Preço:** aceito como "100", "100,00", "150.5" ou "1.234,56".
- **Início:** no formato do `datetime-local`, `AAAA-MM-DDTHH:MM`, no horário de São Paulo.

## 6. Modelo de dados

**Tabela `events`:**

| Coluna | Tipo | Nulo | Padrão | Descrição |
|---|---|---|---|---|
| `id` | `text` | não | — | `evt_` + 12 base32 |
| `organizer_id` | `text` | não | — | FK `users(id)` |
| `name` | `text` | não | — | |
| `venue` | `text` | não | — | local |
| `starts_at` | `timestamptz` | não | — | início |
| `capacity` | `integer` | não | — | CHECK `>= 1` |
| `price_cents` | `integer` | não | — | CHECK `> 0`; preço vigente |
| `status` | `text` | não | `'draft'` | CHECK em `draft`, `published`, `cancelled` |
| `created_at`, `updated_at` | `timestamptz` | não | `now()` | |
| `published_at`, `cancelled_at` | `timestamptz` | sim | — | |

**Índices:**
- `events_organizer_idx (organizer_id, starts_at)`;
- `events_on_sale_idx (starts_at) WHERE status = 'published'`.

## 7. Estratégia de testes

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/eventos/criacao.test.ts` | cria em rascunho com os dados certos; cada violação de R01 → 422 com a mensagem e nada gravado; valores preservados e escapados | F02-AC01, F02-AC02 |
| `tests/eventos/edicao.test.ts` | edita; início no passado na edição → 422; publica e não publica duas vezes; preço muda em publicado; cancelado é somente leitura | F02-AC02, F02-AC03, F02-AC05 |
| `tests/eventos/acesso.test.ts` | lista só os próprios; gestão de outro → 404 sem dados; inexistente → 404; outro organizador não edita nem publica; participante 403 e visitante no login | F02-AC04, **CF01** |
| `tests/eventos/extensoes.test.ts` | seções na ordem, depois dos dados; id repetido recusado; validador só roda quando a lotação muda, dentro da transação, e pode recusar sem gravar nada | P02.2, P02.4 (base de CF04, CF08) |
| `tests/shared/datas.test.ts`, `tests/shared/dinheiro.test.ts` | conversões de data e dinheiro | base de R01 e R12 |

**CF01 (F01 → F02)** é coberto aqui, pela consumidora, como manda a regra de ouro.
