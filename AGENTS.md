# AGENTS.md: porta de entrada para agentes

A Catraca vende ingressos para eventos pequenos. O que o produto faz está no PRD
(`docs/PRD.md`), com as regras do brief de **R01** a **R13** no Apêndice A. Leia o PRD antes de
qualquer feature. Este arquivo diz como trabalhar no repositório.

## Comandos

| Para | Comando | Observação |
|---|---|---|
| Subir o produto | `./scripts/up.sh` | build, banco, migrações e seed; termina quando `/health` responde |
| Derrubar | `./scripts/down.sh` | para tudo que a subida iniciou; os dados ficam no volume (`--volumes` apaga) |
| Rodar os gates | `./scripts/gates.sh` | arquitetura, typecheck, build e testes, num banco descartável |
| Rodar o fluxo do avaliador | `./scripts/fluxo-do-avaliador.sh` | passos 2 a 16 do enunciado contra o produto no ar (`--harness` inclui o 17); use depois de cada merge na `main` |

- **Endereços:** produto e API de parceiros em `http://localhost:3000`. Credenciais da seed e chave de parceiro: `README.md`, seção Credenciais.
- **Numa worktree:** os gates já se isolam sozinhos, cada checkout num projeto Docker próprio. Para subir o produto ao lado de outro checkout, mude a porta e o nome do projeto: `CATRACA_PORT=3101 COMPOSE_PROJECT_NAME=catraca-f04 ./scripts/up.sh`.
- **Não rode `npm test` direto no host:** os testes precisam do PostgreSQL que os gates sobem.

## Fluxo de trabalho de uma feature (SDD)

1. **Estado.** Leia `docs/tracking.json` e pegue a próxima feature da wave atual cujas dependências estejam `done`.
2. **Spec, plano e contrato.** Em `docs/<ID>-<nome>/`:
   - `spec.md` e `plan.md` no formato da skill spec-writer;
   - `contract.md` com pré-requisitos de ambiente, gates, itens verificáveis e o mapeamento critério → item.
   - Cada critério da feature na seção 9.1 do PRD e cada critério cross-feature da 9.2 que a envolve precisa aparecer no mapeamento.
3. **Branch.** Use `feat/<ID>-<nome>`. Na wave paralela, use uma worktree por feature.
4. **Implementação** seguindo o `plan.md`, com testes junto do código. Marque a feature como `in_progress` no tracking.
5. **Gates.** `./scripts/gates.sh` verde. Marque `implemented` no tracking.
6. **Avaliação independente.** Um agente que **não** implementou a feature, com contexto vazio, exercita o contrato no commit indicado.
   - Ele escreve um relatório novo em `docs/<ID>-<nome>/avaliacoes/AAAA-MM-DD-N.md`.
   - Item reprovado volta para correção e para uma **nova** avaliação, num **novo** arquivo.
7. **Fechamento.** Quando o relatório mais recente aprova todos os itens:
   - marque `done` no tracking, com o caminho em `ultimaAvaliacao`;
   - abra o PR para a `main`.

**Commits:** quem faz os commits e os PRs é o humano. Agentes não rodam `git commit`,
`git push` nem `gh pr`. Eles deixam as mudanças prontas e informam os arquivos e uma mensagem
de commit sugerida.

## Regras do projeto

### Produto

- **Brief:** as mensagens de R07 e R10 e os rótulos de status são textos exatos do brief. Não traduza, não reescreva, não acrescente pontuação.
- **API de parceiros:** o contrato (rotas, campos, status HTTP, corpos de erro e ordem dos erros) é fixo. Mudá-lo quebra o avaliador.
- **R05 e R07:** toda escrita que muda as vagas ocupadas de um evento (comprar, reduzir a lotação, cancelar) roda numa transação que trava a linha do evento (`SELECT ... FOR UPDATE`) antes de contar as vagas. Sem exceção: é isso que garante R07 com compras simultâneas.
- **R08 e R11:** a resposta do gateway só muda ingresso que ainda está `pending`, com um `UPDATE ... WHERE status = 'pending'`. É o que impede uma resposta tardia de desfazer um cancelamento.
- **R12:** a receita soma o preço **gravado no ingresso** no momento da compra, nunca o preço atual do evento.
- **Gateway:** o modo padrão é o gateway simulado do brief. O atraso só pode ser encurtado por configuração, nos testes (`GATEWAY_DELAY_SCALE`), nunca no modo padrão.

### Integração entre features (regra de ouro)

Uma feature só consome de outra o que o PRD declara em **Provides**, pelo ponto que a feature
provedora expõe. Se você precisa de algo que não está em Provides, pare: o PRD e a spec da
provedora mudam primeiro, depois o código. Quem consome escreve o teste que prova que o que
foi provido chega e funciona; é esse teste que cobre o critério cross-feature (PRD 9.2).

### Arquitetura

| Pasta | Feature | Pode importar de |
|---|---|---|
| `src/shared/` | infraestrutura comum (config, banco, HTML, ids, dinheiro, datas) | nada do produto |
| `src/contas/` | F01 | `shared` |
| `src/eventos/` | F02 | `shared`, `contas` |
| `src/vendas/` | F03 | `shared`, `contas`, `eventos` |
| `src/parceiros/` | F04 | `shared`, `eventos`, `vendas` |
| `src/portaria/` | F05 | `shared`, `contas`, `eventos`, `vendas` |
| `src/cancelamento/` | F06 | `shared`, `contas`, `eventos`, `vendas`, `parceiros`, `portaria` |
| `src/app.ts`, `src/server.ts` | ponto de composição | tudo |

Essas regras são verificadas por `scripts/check-architecture.mjs`, que roda nos gates. As
convenções que valem para todo o código:

- **Ambiente:** `process.env` só é lido em `src/shared/config.ts`.
- **Tamanho:** nenhum arquivo passa de 400 linhas; uma responsabilidade por arquivo.
- **SQL:** fica nos arquivos `*repositorio.ts` de cada módulo. Migrações vão em `migrations/NNN_descricao.sql`, só para frente.
- **Idioma:** o código e as mensagens ficam em português; a API de parceiros e o banco, em inglês (`events`, `tickets`, `priceCents`).
- **HTML:** é renderizado no servidor, com escape automático (`src/shared/html.ts`). Formulários fazem POST e redirecionam (PRG).

### Testes

- Todo comportamento novo tem teste. Todo bug corrigido ganha um teste de regressão.
- **Integração:** testes de integração usam o PostgreSQL real dos gates; não use mock do banco.
- **R07:** testes de concorrência disparam compras simultâneas em rodadas repetidas, cada uma num evento novo.
- **Organização:** os testes ficam em `tests/<módulo>/`. Os auxiliares ficam em `tests/helpers/`.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD (features, dependências, waves, critérios) | `docs/PRD.md` |
| Estado do projeto | `docs/tracking.json` |
| Spec, plano e contrato de cada feature | `docs/<ID>-<nome>/spec.md`, `plan.md`, `contract.md` |
| Relatórios de avaliação | `docs/<ID>-<nome>/avaliacoes/` |
| Scripts do harness | `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`, `scripts/check-architecture.mjs`, `scripts/fluxo-do-avaliador.sh` |
| Ambiente | `compose.yaml` (produto), `compose.gates.yaml` (gates), `Dockerfile` |
| Instruções para outras ferramentas | `CLAUDE.md` aponta para este arquivo |
