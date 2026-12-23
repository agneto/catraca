#!/usr/bin/env bash
# Derruba tudo que ./scripts/up.sh iniciou: containers e rede do projeto.
# Os dados ficam no volume "catraca_db-data"; para apagá-los também, use --volumes.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "--volumes" ]]; then
  docker compose down --remove-orphans --volumes
else
  docker compose down --remove-orphans
fi
