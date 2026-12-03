#!/bin/sh
# Monta no banco da nuvem a demonstração: 90 dias de histórico de vendas e um turno
# de almoço em andamento (pedidos em todas as etapas, um atrasado, mesas ocupadas).
#
#   sh scripts/turno.sh
#
# Rode na manhã da apresentação: os tempos de espera contam a partir de agora.
# Apaga antes os turnos simulados de dias anteriores e o de hoje, se já existir;
# pedidos reais não são tocados.
set -eu
cd "$(dirname "$0")/.."

api_projeto=smartfood-api
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
falha() { echo "Erro: $1" >&2; exit 1; }

[ -x backend/.venv/bin/python ] || falha "rode antes: sh scripts/apresentacao.sh (instala o backend)"
command -v vercel >/dev/null || falha "instale a CLI da Vercel: npm i -g vercel"

(cd backend && vercel env pull "$tmp/api.env" --environment production --yes >/dev/null) || falha "não consegui ler as variáveis do projeto $api_projeto na Vercel"
nuvem_db="$(sed -n 's/^DATABASE_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' "$tmp/api.env" | head -1)"
[ -n "$nuvem_db" ] || falha "o projeto $api_projeto não tem DATABASE_URL"

# Histórico de 90 dias até ontem, para a IA e os números terem semanas e meses
# para comparar (só pedidos finalizados; não mexe em mesas nem na fila).
(cd backend && DATABASE_URL="$nuvem_db" .venv/bin/python manage.py simular_historico --dias 90)
(cd backend && DATABASE_URL="$nuvem_db" .venv/bin/python manage.py simular_turno --reiniciar)
