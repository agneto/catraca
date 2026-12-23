# Catraca

Venda de ingressos para eventos pequenos: vitrine, área do organizador, check-in e API de
parceiros. Construída em modo agente, a partir do brief, com PRD, spec, plano e contrato por
feature e avaliação independente.

> Em construção. As seções de credenciais, decisões e PRs da wave paralela são completadas
> à medida que as features são entregues.

## Como rodar

**Pré-requisitos:** Linux ou macOS, Docker (com Compose v2) e Git. Node.js não é necessário
para rodar o produto: tudo roda em container.

| Para | Comando |
|---|---|
| Subir (a partir de um clone limpo, com seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` |
| Rodar os gates | `./scripts/gates.sh` |

## Endereços

- **Produto (`$WEB`):** http://localhost:3000
- **API de parceiros (`$API`):** http://localhost:3000

## Credenciais

Criadas pela seed a cada subida (idempotente):

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizadora.a@catraca.dev` | `catraca-org-a` |
| Organizador B | `organizador.b@catraca.dev` | `catraca-org-b` |
| Participante | `participante@catraca.dev` | `catraca-participante` |

**Chave de parceiro** (cabeçalho `X-Api-Key` da API de parceiros): `catraca-parceiro-demo`.

É uma chave de demonstração, pública de propósito, para o avaliador. Para usar outra, suba com
`PARTNER_API_KEY=<outra> ./scripts/up.sh`.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [`docs/PRD.md`](docs/PRD.md) |
| Estado do projeto | [`docs/tracking.json`](docs/tracking.json) |
| Instruções para agentes | [`AGENTS.md`](AGENTS.md) (o `CLAUDE.md` aponta para ele) |
