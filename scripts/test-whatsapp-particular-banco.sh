#!/usr/bin/env bash
# Número só de envio, chat pelo WhatsApp e plantão, num Postgres local descartável. Nada é enviado.
# Uso: PGBIN=/usr/lib/postgresql/16/bin bash scripts/test-whatsapp-particular-banco.sh BASE.sql   (BASE = tabelas e funções do chat e do atendimento)
set -euo pipefail
BASE=${1:?informe o SQL base}; B=${PGBIN:-/usr/lib/postgresql/16/bin}; D=$(mktemp -d); P=${PGPORTA:-5512}; chown postgres "$D"
trap 'su postgres -c "$B/pg_ctl -D $D -m immediate stop >/dev/null" || true; rm -rf "$D"' EXIT
su postgres -c "$B/initdb -D $D -A trust >/dev/null && $B/pg_ctl -D $D -o '-p $P -k /tmp' -w start >/dev/null"
Q="$B/psql -h /tmp -p $P -U postgres -v ON_ERROR_STOP=1 -q -t -A"; $Q -f "$BASE" >/dev/null
for i in 1 2; do for f in supabase/migrations/*_whatsapp_somente_envio_v1.sql supabase/migrations/*_chat_pelo_whatsapp_v1.sql supabase/migrations/*_whatsapp_plantao_v1.sql; do [ -f "$f" ] && PGOPTIONS='-c client_min_messages=warning' $Q -f "$f" >/dev/null; done; done
$Q -f scripts/test-whatsapp-particular-banco.sql
