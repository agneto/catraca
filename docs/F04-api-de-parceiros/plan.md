# Plano de implementação: F04. API de parceiros

**Pré-requisitos:**
- F01, F02 e F03 na `main`, mais o commit de preparação da wave 4:
  - `registrarApiDeParceiros()` já chamado em `src/app.ts` com `{ db, gateway, chave }`;
  - `PARTNER_API_KEY` em `src/shared/config.ts`, `compose.yaml` e no README;
- nenhuma dependência nova;
- roda em paralelo com F05, numa worktree própria; não toca em `src/portaria/` nem em `src/app.ts`.

### Etapa 1: Borda da API

**1. Autenticação.** Exigir `X-Api-Key` em todo o prefixo `/api/partner`, antes de qualquer
leitura do corpo, respondendo `401 {"error":"unauthorized"}`.

**2. Respostas e erros.** Definir o formato JSON de evento, compra, ingresso e erros, e converter
corpo ilegível em `422 {"error":"invalid_request"}` dentro do prefixo.

**3. Validação.** Validar `buyerEmail` e `cardNumber` conforme a seção 4 da spec.

### Etapa 2: Rotas

**4. Listagem.** Eventos à venda (P02.3) com as vagas disponíveis (P03.3), na ordem de início.

**5. Compra.** Validar o corpo e chamar o serviço de compra (P03.2) com o canal de parceiro,
traduzindo os motivos de recusa para `404` e `409`, na ordem do brief.

**6. Consulta.** Ingresso de qualquer canal (P03.1), com `checkedIn`.

### Etapa 3: Testes

**7. Testes.** Cobrir F04-AC01 a AC05 e os cross-feature CF05 e CF06, com rodadas de 30 compras
HTTP simultâneas.
