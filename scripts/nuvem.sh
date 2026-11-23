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
for p in $projetos_front; do
  definir "$p" NEXT_PUBLIC_API_URL "$api_url/api/v1"
  definir "$p" INTERNAL_API_URL "$api_url/api/v1"
  definir "$p" NEXT_PUBLIC_WS_URL off
  [ -n "$groq" ] && definir "$p" GROQ_API_KEY "$groq"
  [ -n "$groq_modelo" ] && definir "$p" GROQ_MODEL "$groq_modelo"
  # O Ollama do Mac deixa de ser obrigatório: sem ele a IA usa a Groq e, por
  # último, o assistente local. O publicar.sh volta a ligá-lo quando quiser.
  vercel env rm OLLAMA_URL production --yes --project "$p" >/dev/null 2>&1 || true
done
vercel redeploy "$site_mesas" --target production >/dev/null 2>&1 &
r1=$!
vercel redeploy "$site_equipe" --target production >/dev/null 2>&1 &
r2=$!
wait $r1 || falha "republicação das mesas"
wait $r2 || falha "republicação da equipe"

echo
echo "SmartFood na nuvem, sem depender deste Mac:"
echo "   API:     $api_url/api/v1/docs/"
echo "   Mesas:   $site_mesas"
echo "   Equipe:  $site_equipe"
