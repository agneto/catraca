#!/usr/bin/env bash
# Sobe o produto a partir de um clone limpo: build, banco, migrações e seed.
# Termina só quando o app responde /health (docker compose --wait).
set -euo pipefail
cd "$(dirname "$0")/.."

command -v docker >/dev/null || { echo "Docker não encontrado." >&2; exit 1; }

docker compose up -d --build --wait

porta="${CATRACA_PORT:-3000}"
echo
echo "Catraca no ar."
echo "  Produto (\$WEB):            http://localhost:${porta}"
echo "  API de parceiros (\$API):   http://localhost:${porta}"
echo "  Credenciais da seed e chave de parceiro: README.md, seção Credenciais."
