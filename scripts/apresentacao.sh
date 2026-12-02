#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
api_port="${SMARTFOOD_API_PORT:-8100}"
site_port="${SMARTFOOD_SITE_PORT:-3100}"
if command -v nc >/dev/null 2>&1; then
  for porta in "$api_port" "$site_port"; do
    if nc -z 127.0.0.1 "$porta" >/dev/null 2>&1; then
      echo "Erro: a porta $porta já está em uso. Use SMARTFOOD_API_PORT ou SMARTFOOD_SITE_PORT para escolher outra." >&2
      exit 1
    fi
  done
fi
export NEXT_PUBLIC_API_URL="http://127.0.0.1:$api_port/api/v1"
export INTERNAL_API_URL="$NEXT_PUBLIC_API_URL"
export NEXT_PUBLIC_WS_URL="ws://127.0.0.1:$api_port"
export CORS_ORIGINS="http://127.0.0.1:$site_port,http://localhost:$site_port"
python_cmd="python3"
if command -v python3.12 >/dev/null 2>&1; then python_cmd="python3.12"
elif command -v uv >/dev/null 2>&1 && uv python find '>=3.12' >/dev/null 2>&1; then python_cmd="$(uv python find '>=3.12')"; fi
"$python_cmd" -c 'import sys; assert sys.version_info >= (3, 12), "Instale Python 3.12 ou superior para executar esta versão."'
"$python_cmd" scripts/preparar-local.py
if [ ! -x backend/.venv/bin/python ]; then
  "$python_cmd" -m venv backend/.venv
fi
backend/.venv/bin/pip install -r backend/requirements.txt
(cd backend && .venv/bin/python manage.py migrate --noinput && .venv/bin/python manage.py seed_apresentacao && .venv/bin/python manage.py collectstatic --noinput)
(cd frontend && npm ci && npm run build)
# IA: carrega o modelo do Ollama antes de abrir o site, para a primeira pergunta não esperar.
ollama_url="$(sed -n 's/^OLLAMA_URL=//p' frontend/.env.local | tail -1)"
ollama_url="${ollama_url:-http://127.0.0.1:11434}"
ollama_model="$(sed -n 's/^OLLAMA_MODEL=//p' frontend/.env.local | tail -1)"
ollama_model="${ollama_model:-qwen3.5:9b}"
if curl -sf "$ollama_url/api/tags" >/dev/null 2>&1; then
  if curl -sf "$ollama_url/api/generate" -d "{\"model\":\"$ollama_model\",\"keep_alive\":\"2h\",\"options\":{\"num_ctx\":16384}}" >/dev/null; then
    echo "IA: Ollama pronto com $ollama_model."
  else
    echo "Aviso: o Ollama não carregou $ollama_model. Rode: ollama pull $ollama_model"
  fi
else
  echo "Aviso: Ollama fora do ar em $ollama_url. Abra o app Ollama; sem ele a IA usa o assistente local."
fi
(cd backend && .venv/bin/python manage.py runserver "127.0.0.1:$api_port" --noreload) &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT INT TERM
api_pronta=""
for _ in $(seq 1 30); do
  if ! kill -0 "$api_pid" 2>/dev/null; then
    echo "Erro: a API encerrou antes de abrir o site." >&2
    exit 1
  fi
  if curl -sf "http://127.0.0.1:$api_port/api/v1/health/" >/dev/null 2>&1; then
    api_pronta=sim
    break
  fi
  sleep 1
done
[ "$api_pronta" = sim ] || { echo "Erro: a API não respondeu em 30 segundos." >&2; exit 1; }
cd frontend
npm run start -- -H 127.0.0.1 -p "$site_port"
