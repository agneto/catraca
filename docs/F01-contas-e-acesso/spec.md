# Spec: F01. Contas e acesso

**Complexidade:** simple.

## 1. Visão técnica

**O que:**
- contas de usuário com papel (`organizer` ou `participant`);
- cadastro de participante, login e logout com sessão por cookie;
- proteção da área de organizador por prefixo de rota;
- o layout comum das páginas;
- a seed idempotente com dois organizadores e um participante.

**Por que:** é a fundação. Toda página precisa saber quem está logado e com qual papel, e
R13 depende de a área de organizador estar fechada para participante e visitante antes de
existir qualquer evento.

**Escopo:**
- **Incluído:**
  - `/cadastro`, `/entrar` e `/sair`;
  - sessão persistida no banco;
  - a proteção de `/organizador` e de tudo abaixo dele;
  - a proteção de rotas de participante por pré-handler;
  - o layout com navegação por papel;
  - uma página inicial provisória em `/` (a vitrine de F03 a substitui);
  - uma página provisória em `/organizador` (a lista de F02 a substitui);
  - a seed.
- **Provides (PRD):**
  - P01.1: `request.usuario` em toda requisição;
  - P01.2: a proteção por prefixo `/organizador` e o pré-handler `exigirParticipante`;
  - P01.3: `pagina()` em `src/shared/layout.ts`;
  - P01.4: `aplicarSeed()`.
- **Fora:** recuperação de senha, edição de perfil e cadastro de organizador pelo produto (PRD seção 7).

## 2. Impacto na arquitetura

| Arquivo | Papel |
|---|---|
| `migrations/001_contas.sql` | tabelas `users` e `sessions` |
| `src/shared/html.ts` | template `html` com escape automático, `bruto()` para HTML confiável |
| `src/shared/layout.ts` | `pagina()`: documento HTML com cabeçalho e navegação conforme o papel |
| `src/shared/ids.ts` | ids com prefixo (`usr_...`) e tokens aleatórios |
| `src/shared/config.ts` | ganha `cookieSeguro` (falso em localhost) |
| `src/contas/senha.ts` | hash e verificação de senha com `scrypt` |
| `src/contas/repositorio.ts` | SQL de usuários e sessões |
| `src/contas/sessao.ts` | carrega `request.usuario` pelo cookie; cria e encerra sessões |
| `src/contas/protecao.ts` | proteção da área `/organizador` e `exigirParticipante` |
| `src/contas/rotas.ts` | rotas de cadastro, login, logout e as duas páginas provisórias |
| `src/contas/paginas.ts` | HTML dos formulários |
| `src/contas/seed.ts` | seed idempotente |
| `src/app.ts` | registra formbody, cookie, sessão, proteção e rotas de contas |
| `src/server.ts` | chama `aplicarSeed()` depois das migrações |

```mermaid
graph TD
    B[Navegador] --> R["src/contas/rotas.ts"]
    B --> H["hook onRequest: sessao.ts"]
    H --> P["protecao.ts (/organizador)"]
    R --> S["sessao.ts"]
    R --> Repo["repositorio.ts"]
    S --> Repo
    Repo --> DB[(PostgreSQL)]
    R --> L["shared/layout.ts"]
```

## 3. Decisões técnicas

| Decisão | Escolha | Alternativa | O que aceitamos |
|---|---|---|---|
| Sessão | token aleatório de 32 bytes no cookie `catraca_sessao` (HttpOnly, SameSite=Lax); no banco só o SHA-256 do token | JWT assinado | uma consulta ao banco por requisição; em troca, logout de verdade e nenhum segredo de assinatura para configurar |
| Senha | `crypto.scrypt` do Node, com sal de 16 bytes e chave de 64 bytes | bcrypt ou argon2 | nenhuma dependência nativa no container |
| Proteção da área | hook `onRequest` por prefixo `/organizador` | pré-handler rota a rota | uma rota nova de F02, F05 ou F06 já nasce protegida; ninguém esquece |
| E-mail único | índice único em `lower(email)` | tipo `citext` | nenhuma extensão do PostgreSQL |
| Seed | `INSERT ... ON CONFLICT (lower(email)) DO UPDATE` com nome, papel e hash da senha | só inserir se não existir | as credenciais do README sempre funcionam depois de subir de novo |
| HTML | template literal com escape obrigatório | motor de templates | sem dependência; escape é o padrão, HTML cru exige `bruto()` |

Sobre CSRF: com SameSite=Lax, o navegador não envia o cookie em POST vindo de outro site.
Para o escopo do MVP, isso basta.

## 4. Componentes

**Rotas (HTML):**

| Método e caminho | Quem | Faz |
|---|---|---|
| `GET /cadastro` | visitante | formulário nome, e-mail, senha |
| `POST /cadastro` | visitante | cria participante, abre sessão, `303 → /` |
| `GET /entrar` | todos | formulário e-mail, senha; aceita `?voltar=/caminho` |
| `POST /entrar` | todos | abre sessão; `303 → voltar` (se for caminho local), senão `/organizador` (organizador) ou `/` (participante) |
| `POST /sair` | logado | apaga a sessão e o cookie, `303 → /` |
| `GET /` | todos | página inicial provisória (substituída pela vitrine em F03) |
| `GET /organizador` | organizador | página provisória da área (substituída pela lista em F02) |

**Proteção (P01.2):**
- **Área de organizador:** qualquer caminho que seja `/organizador` ou comece com `/organizador/`.
  - Sem sessão: `303 → /entrar?voltar=<caminho>`.
  - Participante: `403` com a página "Acesso restrito", que não mostra nada da área.
- **`exigirParticipante`:** pré-handler para rotas de participante.
  - Sem sessão: `303 → /entrar?voltar=<caminho>`.
  - Organizador: `403` "Acesso restrito".

**Navegação do layout (P01.3):**
- todos: "Vitrine";
- participante: "Meus ingressos";
- organizador: "Área do organizador";
- deslogado: "Entrar" e "Criar conta";
- logado: o nome e o botão "Sair".

## 5. Contratos HTTP

Formulários `application/x-www-form-urlencoded`. Respostas HTML.

| Situação | Status | Mensagem na página |
|---|---|---|
| Cadastro ok | `303` (Location `/`) + `Set-Cookie: catraca_sessao=...` | — |
| Nome vazio | `422` | "Informe o nome" |
| E-mail inválido | `422` | "Informe um e-mail válido" |
| Senha com menos de 8 caracteres | `422` | "A senha deve ter pelo menos 8 caracteres" |
| E-mail já cadastrado (sem diferenciar maiúsculas) | `409` | "Já existe uma conta com este e-mail" |
| Login ok | `303` + `Set-Cookie` | — |
| Login errado (e-mail ou senha) | `401` | "E-mail ou senha inválidos" |
| Participante em `/organizador...` | `403` | "Acesso restrito" |
| Visitante em `/organizador...` | `303` (Location `/entrar?voltar=...`) | — |

Nos erros de validação, o formulário volta com os valores digitados, exceto a senha.

## 6. Modelo de dados

**Tabela `users`:**

| Coluna | Tipo | Nulo | Padrão | Descrição |
|---|---|---|---|---|
| `id` | `text` | não | — | `usr_` + 12 caracteres base32 |
| `name` | `text` | não | — | nome exibido |
| `email` | `text` | não | — | como digitado |
| `password_hash` | `text` | não | — | `scrypt$<sal hex>$<chave hex>` |
| `role` | `text` | não | — | `organizer` ou `participant` (CHECK) |
| `created_at` | `timestamptz` | não | `now()` | |

Índice único: `users_email_unique` em `lower(email)`.

**Tabela `sessions`:**

| Coluna | Tipo | Nulo | Padrão | Descrição |
|---|---|---|---|---|
| `token_hash` | `text` | não | — | SHA-256 hex do token do cookie (PK) |
| `user_id` | `text` | não | — | FK `users(id)` ON DELETE CASCADE |
| `expires_at` | `timestamptz` | não | — | criação + 7 dias |
| `created_at` | `timestamptz` | não | `now()` | |

Índice: `sessions_user_id_idx` em `user_id`.

**Seed (P01.4):**

| Papel | Nome | E-mail | Senha |
|---|---|---|---|
| organizador A | Ana Organizadora | `organizadora.a@catraca.dev` | `catraca-org-a` |
| organizador B | Bruno Organizador | `organizador.b@catraca.dev` | `catraca-org-b` |
| participante | Paula Participante | `participante@catraca.dev` | `catraca-participante` |

## 7. Estratégia de testes

Testes de integração com PostgreSQL real, pela aplicação montada (`app.inject`), com um
"navegador" de teste que guarda cookies (`tests/helpers/navegador.ts`).

| Arquivo | Testes | Critérios |
|---|---|---|
| `tests/contas/cadastro.test.ts` | cadastro cria participante e já loga; e-mail duplicado com outra caixa → 409; nome vazio, e-mail inválido e senha curta → 422 com valores preservados | F01-AC01 |
| `tests/contas/login.test.ts` | login das três contas da seed; destino por papel; `voltar` só aceita caminho local; credenciais erradas → 401 sem dizer qual campo; logout apaga a sessão; cookie com token desconhecido → visitante | F01-AC02 |
| `tests/contas/protecao.test.ts` | visitante em `/organizador` e `/organizador/qualquer` → 303 para login; participante → 403 sem dados da área; organizador → 200; `exigirParticipante` recusa organizador e visitante | F01-AC03, base de CF01, CF02 e CF07 |
| `tests/contas/seed.test.ts` | seed duas vezes → três contas, sem erro; senhas da seed válidas depois da segunda execução | F01-AC04 |
| `tests/shared/html.test.ts` | escape de `<`, `>`, `&`, `"` e `'`; `bruto()` não escapa | base de todas as páginas |

Os critérios cross-feature em que F01 é provedora (CF01, CF02 e CF07) são verificados nos
contratos das consumidoras (F02, F03 e F05), como manda a regra de ouro do `AGENTS.md`.
