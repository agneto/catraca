# Plano de implementação: F05. Check-in e painel

**Pré-requisitos:**
- F01, F02 e F03 na `main`, mais o commit de preparação da wave 4:
  - `registrarPortaria()` já chamado em `src/app.ts` com `{ db, extensoes }`;
  - a spec de F02 declarando em P02.2 `buscarEventoDoOrganizador()` e `responderEventoNaoEncontrado()` para as ações das seções;
- nenhuma dependência nova nem variável de ambiente nova;
- roda em paralelo com F04, numa worktree própria; não toca em `src/parceiros/` nem em `src/app.ts`.

### Etapa 1: Regras

**1. Repositório.** Escrever as contagens do painel por status e a marcação atômica do check-in
(só ingresso confirmado e ainda sem check-in).

**2. Check-in.** Aplicar R10 na ordem da seção 5 da spec, com o evento travado, normalizando o
código digitado.

**3. Painel.** Calcular os seis números de R12, com as vagas disponíveis de P03.3.

### Etapa 2: Página de gestão

**4. Seções.** Registrar as seções `painel` (ordem 20) e `check-in` (ordem 30) no ponto de
extensão de F02.

**5. Rota do check-in.** Receber o código, conferir que o evento é do organizador logado e
responder com a página de gestão e a mensagem na seção de check-in.

### Etapa 3: Testes

**6. Testes.** Cobrir F05-AC01 a AC05 e os cross-feature CF07, CF08 e CF09, incluindo dois
check-ins simultâneos do mesmo código.
