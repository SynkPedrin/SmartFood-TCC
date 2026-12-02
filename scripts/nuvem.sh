#!/bin/sh
# Coloca a API do SmartFood na nuvem (Vercel + Postgres Neon), sem depender
# deste Mac: o sistema fica no ar 24 h, mesmo com o computador desligado.
#
# Pré-requisito (uma vez): o banco Neon ligado ao projeto da API.
#   cd backend && vercel integration add neon --name smartfood-db
#
# Depois:
#   sh scripts/nuvem.sh
#
# O que faz: copia os dados do SQLite local para o Postgres, publica a API em
# https://smartfood-tcc-api.vercel.app, aponta os dois sites para ela e republica.
# Pode rodar de novo sem duplicar nada (a cópia de dados só acontece se o
# banco da nuvem estiver vazio).
set -eu
cd "$(dirname "$0")/.."
api_projeto=smartfood-api
api_url="https://smartfood-tcc-api.vercel.app"  # "smartfood-api.vercel.app" já pertence a outra conta
site_mesas="https://smartfood-mesas.vercel.app"
site_equipe="https://smartfood-equipe.vercel.app"
projetos_front="smart-food-tcc-4k2l smartfood-equipe"
py=backend/.venv/bin/python
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

falha() { echo "Erro: $1" >&2; exit 1; }
command -v vercel >/dev/null || falha "instale a CLI da Vercel: npm i -g vercel"
[ -x "$py" ] || falha "rode antes: sh scripts/apresentacao.sh (instala o backend)"
[ -f backend/.vercel/project.json ] || (cd backend && vercel link --yes --project "$api_projeto" >/dev/null)

echo "1/5 Banco da nuvem"
(cd backend && vercel env pull "$tmp/api.env" --environment production --yes >/dev/null)
nuvem_db="$(sed -n 's/^DATABASE_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' "$tmp/api.env" | head -1)"
[ -n "$nuvem_db" ] || falha "o projeto $api_projeto não tem DATABASE_URL. Rode: cd backend && vercel integration add neon --name smartfood-db"
segredo() { sed -n "s/^$1=//p" backend/.env | tail -1; }

echo "2/5 Estrutura e dados"
local_db="sqlite:///$(pwd)/backend/db.sqlite3"
(cd backend && DATABASE_URL="$nuvem_db" .venv/bin/python manage.py migrate --noinput >/dev/null)
vazio="$(cd backend && DATABASE_URL="$nuvem_db" .venv/bin/python -c "
import django, os; os.environ.setdefault('DJANGO_SETTINGS_MODULE','smartfood.settings'); django.setup()
from apps.produtos.models import Produto; print('sim' if not Produto.objects.exists() else 'nao')")"
if [ "$vazio" = sim ]; then
  (cd backend && DATABASE_URL="$local_db" .venv/bin/python manage.py dumpdata --natural-foreign --natural-primary \
    -e contenttypes -e auth.permission -e sessions -e admin.logentry -e authtoken -o "$tmp/dados.json")
  (cd backend && DATABASE_URL="$nuvem_db" .venv/bin/python manage.py loaddata "$tmp/dados.json")
  echo "   dados copiados do SQLite local"
else
  echo "   banco da nuvem já tem dados: nada copiado"
fi

echo "3/5 Variáveis da API"
definir() { # $1 projeto, $2 nome, $3 valor
  vercel env add "$2" production --value "$3" --force --yes --project "$1" >/dev/null 2>&1 || falha "não gravei $2 em $1"
}
chave="$(segredo SECRET_KEY)"; [ -n "$chave" ] || chave="$(openssl rand -hex 32)"
definir "$api_projeto" SECRET_KEY "$chave"
definir "$api_projeto" DEBUG False
definir "$api_projeto" ALLOWED_HOSTS ".vercel.app,localhost"
definir "$api_projeto" CORS_ORIGINS "$site_mesas,$site_equipe"
definir "$api_projeto" CSRF_TRUSTED_ORIGINS "$site_mesas,$site_equipe"
[ -n "$(segredo DEMO_PASSWORD)" ] && definir "$api_projeto" DEMO_PASSWORD "$(segredo DEMO_PASSWORD)"

echo "4/5 Publicando a API"
(cd backend && vercel deploy --prod --yes > "$tmp/deploy.log" 2>&1) || { cat "$tmp/deploy.log"; falha "deploy da API"; }
# O endereço fixo é um alias: liga ao deploy novo (os gerados pedem login da Vercel).
deploy_url="$(grep -oE 'https://[a-z0-9-]+\.vercel\.app' "$tmp/deploy.log" | grep -v "${api_url#https://}" | tail -1)"
[ -n "$deploy_url" ] || falha "não achei o endereço do deploy da API"
(cd backend && vercel alias set "$deploy_url" "${api_url#https://}" >/dev/null 2>&1) || falha "não liguei $api_url ao deploy"
for _ in $(seq 1 30); do curl -sf -m 15 "$api_url/api/v1/health/" >/dev/null && break; sleep 4; done
curl -sf -m 15 "$api_url/api/v1/health/" >/dev/null || falha "a API não respondeu em $api_url"
echo "   API no ar: $api_url"

echo "5/5 Apontando os sites para a API e republicando"
groq="$(sed -n 's/^GROQ_API_KEY=//p' frontend/.env.local | tail -1)"
groq_modelo="$(sed -n 's/^GROQ_MODEL=//p' frontend/.env.local | tail -1)"
anthropic="${ANTHROPIC_API_KEY:-$(sed -n 's/^ANTHROPIC_API_KEY=//p' frontend/.env.local | tail -1)}"
anthropic_modelo="${ANTHROPIC_MODEL:-claude-sonnet-5-5}"
[ -n "$anthropic" ] || falha "defina ANTHROPIC_API_KEY para publicar a IA com Claude"
for p in $projetos_front; do
  modo=equipe
  [ "$p" = smart-food-tcc-4k2l ] && modo=mesa
  definir "$p" NEXT_PUBLIC_API_URL "$api_url/api/v1"
  definir "$p" INTERNAL_API_URL "$api_url/api/v1"
  definir "$p" NEXT_PUBLIC_WS_URL off
  definir "$p" NEXT_PUBLIC_SITE "$modo"
  definir "$p" NEXT_PUBLIC_MESA_URL "$site_mesas"
  definir "$p" NEXT_PUBLIC_EQUIPE_URL "$site_equipe"
  definir "$p" ANTHROPIC_API_KEY "$anthropic"
  definir "$p" ANTHROPIC_MODEL "$anthropic_modelo"
  [ -n "$groq" ] && definir "$p" GROQ_API_KEY "$groq"
  [ -n "$groq_modelo" ] && definir "$p" GROQ_MODEL "$groq_modelo"
  # Nenhuma variável antiga pode reativar o Ollama local na função serverless.
  for variavel in OLLAMA_URL OLLAMA_MODEL OLLAMA_API_KEY; do
    vercel env rm "$variavel" production --yes --project "$p" >/dev/null 2>&1 || true
  done
done
# Envia o código local atual; redeploy de uma URL antiga não incluiria as
# correções que ainda não passaram por um commit/push.
(vercel deploy --prod --yes --project smart-food-tcc-4k2l > "$tmp/front-mesas.log" 2>&1) &
r1=$!
(vercel deploy --prod --yes --project smartfood-equipe > "$tmp/front-equipe.log" 2>&1) &
r2=$!
wait $r1 || { cat "$tmp/front-mesas.log"; falha "republicação das mesas"; }
wait $r2 || { cat "$tmp/front-equipe.log"; falha "republicação da equipe"; }
curl -sf -m 30 "$site_mesas" >/dev/null || falha "o site das mesas não respondeu após o deploy"
curl -sf -m 30 "$site_equipe" >/dev/null || falha "o site da equipe não respondeu após o deploy"

echo
echo "SmartFood na nuvem, sem depender deste Mac:"
echo "   API:     $api_url/api/v1/docs/"
echo "   Mesas:   $site_mesas"
echo "   Equipe:  $site_equipe"
