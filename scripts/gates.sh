#!/usr/bin/env bash
# Gates do projeto, num ambiente isolado e descartável:
#   1. arquitetura (scripts/check-architecture.mjs)
#   2. typecheck (tsc --noEmit)
#   3. build (tsc)
#   4. testes automatizados (Vitest: unitários, integração com PostgreSQL e concorrência)
# Cada checkout (main ou worktree) usa um projeto Docker próprio, então dois
# agentes em worktrees diferentes podem rodar os gates ao mesmo tempo.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v docker >/dev/null || { echo "Docker não encontrado." >&2; exit 1; }

sufixo=$(pwd | cksum | cut -d' ' -f1)
export COMPOSE_PROJECT_NAME="catraca-gates-${sufixo}"
arquivo=compose.gates.yaml
limpar() { docker compose -f "$arquivo" down --remove-orphans --volumes >/dev/null 2>&1 || true; }
trap limpar EXIT

limpar
docker compose -f "$arquivo" build --quiet gates
docker compose -f "$arquivo" run --rm -e CI=1 -e NO_COLOR=1 gates
echo
echo "Gates: OK"
