#!/usr/bin/env bash
# Fluxo do avaliador (passos 2 a 16 do enunciado), automatizado contra o produto no ar.
# Com --harness, roda também o passo 17 (gates, derrubar, subir de novo).
#
# Uso:  ./scripts/up.sh && ./scripts/fluxo-do-avaliador.sh [--harness]
# Variáveis: WEB e API (padrão http://localhost:3000) e KEY (padrão: a chave do README).
# Depende só de bash, curl e node (o Node LTS que o avaliador já tem), para ler JSON e medir tempo.
set -u

WEB=${WEB:-http://localhost:${CATRACA_PORT:-3000}}
API=${API:-$WEB}
KEY=${KEY:-catraca-parceiro-demo}
HARNESS=${1:-}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
SUFIXO=$(date +%H%M%S)
FALHAS=0

# ---------- relato ----------
passo() { printf '\n== %s\n' "$1"; }
ok() { printf '  ok     %s\n' "$1"; }
falha() { printf '  FALHA  %s\n' "$1"; FALHAS=$((FALHAS + 1)); }
igual() { if [ "$2" = "$3" ]; then ok "$1"; else falha "$1 (esperado: $2; obtido: $3)"; fi; }
contem() { case "$2" in *"$3"*) ok "$1" ;; *) falha "$1 (não encontrei: $3)" ;; esac; }
nao_contem() { case "$2" in *"$3"*) falha "$1 (encontrei: $3)" ;; *) ok "$1" ;; esac; }

# ---------- tempo e JSON (node) ----------
agora_ms() { node -e 'process.stdout.write(String(Date.now()))'; }
desde_s() { node -e 'process.stdout.write(((Date.now() - Number(process.argv[1])) / 1000).toFixed(1))' "$1"; }
esperar_ate_s() { node -e 'const f = Number(process.argv[1]) + Number(process.argv[2]) * 1000; setTimeout(() => {}, Math.max(0, f - Date.now()))' "$1" "$2"; }
campo() { node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => { try { const v = JSON.parse(s)[process.argv[1]]; process.stdout.write(v === undefined ? "" : String(v)); } catch { process.stdout.write(""); } })' "$1"; }
na_listagem() { # id campo → valor do evento na listagem da API, ou "ausente"
  curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" |
    node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => { const e = JSON.parse(s).find((x) => x.id === process.argv[1]); process.stdout.write(e ? String(e[process.argv[2]]) : "ausente"); })' "$1" "$2"
}

# ---------- interface ----------
entrar() { curl -s -o /dev/null -c "$TMP/$1" -b "$TMP/$1" --data-urlencode "email=$2" --data-urlencode "senha=$3" "$WEB/entrar"; }
mes_que_vem() { node -e 'const d = new Date(Date.now() + 30 * 864e5 - 3 * 36e5); process.stdout.write(d.toISOString().slice(0, 10) + "T21:00")'; }
ontem() { node -e 'const d = new Date(Date.now() - 864e5 - 3 * 36e5); process.stdout.write(d.toISOString().slice(0, 16))'; }
criar_evento() { # sessao nome lotacao preco → id
  curl -s -o /dev/null -w '%{redirect_url}' -b "$TMP/$1" --data-urlencode "nome=$2" --data-urlencode "local=Bar do Porão" \
    --data-urlencode "inicio=$(mes_que_vem)" --data-urlencode "lotacao=$3" --data-urlencode "preco=$4" "$WEB/organizador/eventos" |
    grep -oE 'evt_[a-z2-7]+'
}
editar_evento() { # sessao id nome lotacao preco → status HTTP
  curl -s -o /dev/null -w '%{http_code}' -b "$TMP/$1" --data-urlencode "nome=$3" --data-urlencode "local=Bar do Porão" \
    --data-urlencode "inicio=$(mes_que_vem)" --data-urlencode "lotacao=$4" --data-urlencode "preco=$5" "$WEB/organizador/eventos/$2"
}
publicar() { curl -s -o /dev/null -w '%{http_code}' -b "$TMP/$1" -X POST "$WEB/organizador/eventos/$2/publicar"; }
cancelar() { curl -s -o /dev/null -w '%{http_code}' -b "$TMP/$1" -X POST "$WEB/organizador/eventos/$2/cancelar"; }
pagina() { curl -s -b "$TMP/$1" "$WEB$2"; }
check_in() { curl -s -b "$TMP/$1" --data-urlencode "codigo=$3" "$WEB/organizador/eventos/$2/check-in" | sed -n 's/.*data-resultado-check-in[^>]*>\([^<]*\)<.*/\1/p'; }
painel() { # sessao id → "confirmados pendentes check-ins vagas receita estornados"
  pagina "$1" "/organizador/eventos/$2" | grep -oE 'data-painel="[a-z-]+"[^>]*>[^<]*' | sed 's/.*>//' | paste -sd'|' -
}
status_na_vitrine() { # sessao id-do-ingresso → pendente | confirmado | ...
  pagina "$1" /meus-ingressos | grep -A4 "id=\"$2\"" | grep -oE 'pendente|confirmado|recusado|cancelado|estornado' | head -1
}
codigo_na_vitrine() { pagina "$1" /meus-ingressos | grep -A6 "id=\"$2\"" | grep -oE '<code>[A-Z2-9]{8}</code>' | sed 's/<[^>]*>//g'; }

# ---------- API ----------
comprar_api() { # evento cartao email → "corpo|status"
  curl -s -w '|%{http_code}' -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" \
    -H 'Content-Type: application/json' -d "{\"buyerEmail\":\"$3\",\"cardNumber\":\"$2\"}"
}
status_api() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1" | campo status; }
esperar_status_api() { # ticket status prazo_s → segundos até o status, ou "nunca"
  local t0; t0=$(agora_ms)
  while [ "$(node -e 'process.stdout.write(String((Date.now() - Number(process.argv[1])) < Number(process.argv[2]) * 1000))' "$t0" "$3")" = true ]; do
    [ "$(status_api "$1")" = "$2" ] && { desde_s "$t0"; return; }
    sleep 0.25
  done
  printf 'nunca'
}
rajada() { # evento → "N 202 / M 409"
  seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API/api/partner/events/$1/purchases" \
    -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' \
    -d "{\"buyerEmail\":\"carga{}@example.com\",\"cardNumber\":\"4000000000000001\"}" | sort | uniq -c | awk '{printf "%s %s ", $1, $2}'
}

printf 'Fluxo do avaliador contra %s (API %s)\n' "$WEB" "$API"
igual "produto no ar (/health)" '{"status":"ok"}' "$(curl -s "$WEB/health")"
entrar a organizadora.a@catraca.dev catraca-org-a
entrar b organizador.b@catraca.dev catraca-org-b
entrar p participante@catraca.dev catraca-participante

passo "2. E1 em rascunho fica fora da vitrine e da API"
NOME_E1="E1 Jazz $SUFIXO"
E1=$(criar_evento a "$NOME_E1" 2 100,00)
contem "E1 criado" "$E1" evt_
nao_contem "vitrine deslogada sem E1" "$(curl -s "$WEB/")" "$NOME_E1"
igual "listagem da API sem E1" ausente "$(na_listagem "$E1" id)"

passo "3. Criar com a data de ontem é rejeitado"
R=$(curl -s -w '|%{http_code}' -b "$TMP/a" --data-urlencode "nome=Ontem $SUFIXO" --data-urlencode "local=X" \
  --data-urlencode "inicio=$(ontem)" --data-urlencode "lotacao=2" --data-urlencode "preco=100" "$WEB/organizador/eventos")
igual "status da criação" 422 "${R##*|}"
contem "mensagem" "$R" "A data de início precisa estar no futuro"

passo "4. Publicar E1: aparece na vitrine e na API"
igual "publicar" 303 "$(publicar a "$E1")"
contem "vitrine deslogada com E1" "$(curl -s "$WEB/")" "$NOME_E1"
igual "availableSeats" 2 "$(na_listagem "$E1" availableSeats)"
igual "priceCents" 10000 "$(na_listagem "$E1" priceCents)"

passo "5. Conta nova compra E1 na vitrine: pendente e, em até 5 s, confirmado (C1)"
EMAIL_NOVO="nova.$SUFIXO.$$@example.com"
igual "cadastro" 303 "$(curl -s -o /dev/null -w '%{http_code}' -c "$TMP/n" -b "$TMP/n" --data-urlencode "nome=Nova Participante" \
  --data-urlencode "email=$EMAIL_NOVO" --data-urlencode "senha=senha-nova-123" "$WEB/cadastro")"
T0=$(agora_ms)
T1=$(curl -s -o /dev/null -w '%{redirect_url}' -b "$TMP/n" -d cartao=4000000000000001 "$WEB/eventos/$E1/comprar" | grep -oE 'tkt_[a-z2-7]+')
igual "Meus ingressos: pendente" pendente "$(status_na_vitrine n "$T1")"
while [ "$(status_na_vitrine n "$T1")" = pendente ] && [ "$(node -e 'process.stdout.write(String(Date.now() - Number(process.argv[1]) < 8000))' "$T0")" = true ]; do sleep 0.25; done
S=$(desde_s "$T0")
igual "Meus ingressos: confirmado" confirmado "$(status_na_vitrine n "$T1")"
igual "confirmado em até 5 s (${S} s)" true "$(node -e 'process.stdout.write(String(Number(process.argv[1]) <= 5))' "$S")"
C1=$(codigo_na_vitrine n "$T1")
igual "código C1 com 8 caracteres" 8 "${#C1}"

passo "6. Compra de E1 pela API com 0004: 202 pending (T2, C2); availableSeats 0"
T6=$(agora_ms)
R=$(comprar_api "$E1" 4000000000000004 t2@example.com)
igual "status" 202 "${R##*|}"
igual "pending" pending "$(printf '%s' "${R%|*}" | campo status)"
T2=$(printf '%s' "${R%|*}" | campo ticketId)
C2=$(printf '%s' "${R%|*}" | campo code)
igual "availableSeats" 0 "$(na_listagem "$E1" availableSeats)"

passo "7. Antes de 30 s: API responde 409 sold_out; a vitrine mostra Ingressos esgotados"
R=$(comprar_api "$E1" 4000000000000001 t2b@example.com)
igual "status" 409 "${R##*|}"
igual "erro" sold_out "$(printf '%s' "${R%|*}" | campo error)"
contem "vitrine do participante" "$(pagina n /)" "Ingressos esgotados"
igual "ainda antes de 30 s" true "$(node -e 'process.stdout.write(String(Date.now() - Number(process.argv[1]) < 30000))' "$T6")"

passo "8. Passados 45 s do passo 6: T2 declined, availableSeats 1; T3 confirma em até 5 s"
esperar_ate_s "$T6" 45
igual "T2" declined "$(status_api "$T2")"
igual "availableSeats" 1 "$(na_listagem "$E1" availableSeats)"
R=$(comprar_api "$E1" 4000000000000001 t3@example.com)
T3=$(printf '%s' "${R%|*}" | campo ticketId)
S=$(esperar_status_api "$T3" confirmed 5.5)
igual "T3 confirmado em até 5 s (${S} s)" true "$(node -e 'process.stdout.write(String(process.argv[1] !== "nunca" && Number(process.argv[1]) <= 5))' "$S")"

passo "9. Lotação 1 rejeitada; preço 150 e lotação 3 aceitos; T4; painel"
igual "lotação 1" 422 "$(editar_evento a "$E1" "$NOME_E1" 1 100,00)"
igual "preço 150 e lotação 3" 303 "$(editar_evento a "$E1" "$NOME_E1" 3 150,00)"
R=$(comprar_api "$E1" 4000000000000001 t4@example.com)
T4=$(printf '%s' "${R%|*}" | campo ticketId)
igual "T4 confirmado" true "$([ "$(esperar_status_api "$T4" confirmed 6)" != nunca ] && echo true || echo false)"
igual "painel de E1" "3|0|0|0|R\$ 350,00|0" "$(painel a "$E1")"

passo "10. Check-in de E1"
igual "C1" "Entrada liberada" "$(check_in a "$E1" "$C1")"
igual "C1 de novo" "Ingresso já utilizado" "$(check_in a "$E1" "$C1")"
igual "C2" "Ingresso não confirmado" "$(check_in a "$E1" "$C2")"
igual "ZZZZZZZZ" "Ingresso inválido para este evento" "$(check_in a "$E1" ZZZZZZZZ)"
igual "painel: Check-ins 1" "3|0|1|0|R\$ 350,00|0" "$(painel a "$E1")"

passo "11. Isolamento entre organizadores, participante e visitante"
nao_contem "lista de B sem E1" "$(pagina b /organizador)" "$NOME_E1"
PB=$(pagina b "/organizador/eventos/$E1")
nao_contem "página de E1 para B: sem nome" "$PB" "$NOME_E1"
nao_contem "página de E1 para B: sem painel" "$PB" "data-painel"
nao_contem "página de E1 para B: sem códigos" "$PB" "$C1"
NOME_E2="E2 Bruno $SUFIXO"
E2=$(criar_evento b "$NOME_E2" 1 20,00)
igual "B publica E2" 303 "$(publicar b "$E2")"
igual "E2 na listagem da API" "$NOME_E2" "$(na_listagem "$E2" name)"
R=$(comprar_api "$E2" 4000000000000001 c3@example.com)
igual "compra de E2" 202 "${R##*|}"
C3=$(printf '%s' "${R%|*}" | campo code)
nao_contem "página de E1 para a participante" "$(pagina p "/organizador/eventos/$E1")" "$NOME_E1"
nao_contem "página de E1 para o visitante" "$(curl -sL "$WEB/organizador/eventos/$E1")" "$NOME_E1"
igual "C3 no check-in de E1" "Ingresso inválido para este evento" "$(check_in a "$E1" "$C3")"

passo "12. E3: T5 (0003) e T6 (0001); cancelar antes de 30 s"
E3=$(criar_evento a "E3 Cancelável $SUFIXO" 5 50,00)
igual "publicar E3" 303 "$(publicar a "$E3")"
T12=$(agora_ms)
R=$(comprar_api "$E3" 4000000000000003 t5@example.com); T5=$(printf '%s' "${R%|*}" | campo ticketId)
R=$(comprar_api "$E3" 4000000000000001 t6@example.com); T6ID=$(printf '%s' "${R%|*}" | campo ticketId); C6=$(printf '%s' "${R%|*}" | campo code)
igual "T6 confirmado" true "$([ "$(esperar_status_api "$T6ID" confirmed 6)" != nunca ] && echo true || echo false)"
igual "cancelar E3" 303 "$(cancelar a "$E3")"
TC=$(agora_ms)
igual "cancelado antes de 30 s da compra de T5" true "$(node -e 'process.stdout.write(String(Date.now() - Number(process.argv[1]) < 30000))' "$T12")"

passo "13. E3 sai da vitrine e da API; T6 refunded e T5 cancelled em até 10 s"
nao_contem "vitrine sem E3" "$(curl -s "$WEB/")" "E3 Cancelável $SUFIXO"
igual "listagem sem E3" ausente "$(na_listagem "$E3" id)"
R=$(comprar_api "$E3" 4000000000000001 t7@example.com)
igual "compra de E3" "404 event_not_available" "${R##*|} $(printf '%s' "${R%|*}" | campo error)"
igual "T6" refunded "$(status_api "$T6ID")"
igual "T5" cancelled "$(status_api "$T5")"
igual "em até 10 s" true "$(node -e 'process.stdout.write(String(Date.now() - Number(process.argv[1]) < 10000))' "$TC")"
PG=$(pagina a "/organizador/eventos/$E3")
contem "página de E3: Evento cancelado" "$PG" "Evento cancelado"
nao_contem "página de E3: sem edição" "$PG" "action=\"/organizador/eventos/$E3\""
igual "editar E3" 409 "$(editar_evento a "$E3" "Outro nome" 5 50,00)"

passo "14. Passados 45 s de T5: continua cancelled; check-in e painel de E3"
esperar_ate_s "$T12" 45
igual "T5" cancelled "$(status_api "$T5")"
igual "C6 no check-in" "Evento cancelado" "$(check_in a "$E3" "$C6")"
igual "painel de E3" "0|0|0|0|R\$ 0,00|1" "$(painel a "$E3")"

passo "15. Rajada de 30 compras simultâneas pela API em lotação 5 (E4 e E5)"
for n in 4 5; do
  E=$(criar_evento a "E$n Rajada $SUFIXO" 5 10,00)
  publicar a "$E" >/dev/null
  igual "E$n: rajada" "5 202 25 409 " "$(rajada "$E")"
  esperar_ate_s "$(agora_ms)" 6
  igual "E$n: painel (Confirmados 5, Vagas 0) em até 10 s" "5|0|0|0|R\$ 50,00|0" "$(painel a "$E")"
done

passo "16. Erros da API"
for rota in "GET /api/partner/events" "POST /api/partner/events/$E1/purchases" "GET /api/partner/tickets/$T3"; do
  metodo=${rota%% *}; caminho=${rota#* }
  igual "$rota sem chave" '401 {"error":"unauthorized"}' "$(curl -s -w ' %{http_code}' -X "$metodo" "$API$caminho" | awk '{print $NF, $1}')"
  igual "$rota com chave errada" '401 {"error":"unauthorized"}' "$(curl -s -w ' %{http_code}' -X "$metodo" -H 'X-Api-Key: errada' "$API$caminho" | awk '{print $NF, $1}')"
done
R=$(comprar_api "$E1" 123 x@example.com)
igual "cardNumber 123" "422 invalid_request" "${R##*|} $(printf '%s' "${R%|*}" | campo error)"
igual "ticket inexistente" "404 ticket_not_found" "$(curl -s -w ' %{http_code}' -H "X-Api-Key: $KEY" "$API/api/partner/tickets/tkt_naoexiste" | awk '{print $NF}') $(curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/tkt_naoexiste" | campo error)"

if [ "$HARNESS" = "--harness" ]; then
  passo "17. Gates, derrubar e subir de novo"
  if ./scripts/gates.sh >"$TMP/gates.log" 2>&1; then ok "gates"; else falha "gates (veja a saída de ./scripts/gates.sh)"; fi
  ./scripts/down.sh >/dev/null 2>&1
  igual "porta fechada depois de derrubar" 000 "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$WEB/health")"
  igual "nenhum container do projeto rodando" 0 "$(docker ps --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME:-catraca}" -q | wc -l | tr -d ' ')"
  ./scripts/up.sh >/dev/null 2>&1
  igual "sobe de novo" '{"status":"ok"}' "$(curl -s "$WEB/health")"
  igual "login da seed depois de subir de novo" "$WEB/organizador" "$(curl -s -o /dev/null -w '%{redirect_url}' -d 'email=organizadora.a@catraca.dev&senha=catraca-org-a' "$WEB/entrar")"
fi

printf '\n'
if [ "$FALHAS" -eq 0 ]; then printf 'Fluxo do avaliador: OK\n'; else printf 'Fluxo do avaliador: %s falha(s)\n' "$FALHAS"; exit 1; fi
