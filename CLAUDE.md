# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SmartFood is a restaurant management system (TCC UniSalesiano 2026). It has a Django REST Framework backend and a Next.js 15 frontend, orchestrated via Docker Compose.

## Commands

### Full stack (recommended)
```bash
# Copy env and start everything
cp .env.example .env
docker compose up --build
```
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000/api/v1/
- Swagger UI: http://localhost:8000/api/v1/docs/
- ReDoc: http://localhost:8000/api/v1/redoc/

### Frontend (standalone)
```bash
cd frontend
npm install
npm run dev       # dev server on :3000
npm run build     # production build
npm run lint      # ESLint
```

### Backend (standalone)
```bash
cd backend
pip install -r requirements.txt
python manage.py makemigrations
python manage.py migrate
python manage.py runserver
```

> Postgres is exposed on **port 5433** (not 5432) to avoid conflicts with local installations.

## Architecture

### Backend - `backend/`

Django project named `smartfood`. All domain logic lives in `apps/`:

| App | Purpose |
|-----|---------|
| `apps/categorias` | Product categories |
| `apps/produtos` | Menu items (FK → Categoria, image upload via Pillow) |
| `apps/mesas` | Tables with status choices and auto-generated QR codes |
| `apps/pedidos` | Orders + items, kitchen queue, WebSocket consumer, `seed_demo` command |

Each app follows the same layout: `models.py → serializers.py → views.py → urls.py`. All apps register at `api/v1/` - see [backend/smartfood/urls.py](backend/smartfood/urls.py).

DRF is configured with `drf-spectacular` (OpenAPI), `django-filter`, pagination (20/page), and search/ordering filters globally.

**Orders** are the core domain. `ItemPedido.preco_unitario` freezes the price at order time. `Pedido.TRANSICOES` is an explicit state machine validated in the serializer (no skipping, no going back, no cancelling once `pronto`). Creating an order occupies the table; closing its last open order frees it.

**Auth**: DRF token (`rest_framework.authtoken`). Default permission is `smartfood.permissions.LeituraPublicaEscritaAutenticada` (public read, authenticated write). `PermissaoPedido` makes `create` public - the customer at the table has no account - while listing and mutating require login. Endpoints: `/api/v1/auth/login/`, `/logout/`, `/eu/`.

**Realtime**: `apps/pedidos/consumers.py` serves `ws/cozinha/`, authenticated by the same token via query string. A `post_save` signal sends a short notice (id, status, novo) and the client refetches from the API, so the DB stays the single source of truth. `CHANNEL_LAYERS` picks Redis only if the host actually resolves, else falls back to in-memory - the compose `REDIS_URL` points at host `redis`, which does not exist outside Docker.

Local dev without Docker: `DATABASE_URL="sqlite:///db.sqlite3"` with Python 3.12 (Django 5.2 needs ≥ 3.10; the old `backend/.venv-local` is Python 3.9 and no longer works). Run `python manage.py seed_demo` to populate; it also creates user `admin`. For the official 24-item menu (every item has a photo; items without photos were removed) run `python manage.py seed_menu` (idempotent by `Produto.slug`); photos live in `frontend/public/images/menu/<categoria>/<slug>.webp` and the command copies them into `backend/media/produtos/` for the API to serve.

Config is 12-factor via `python-decouple`. `DATABASE_URL` takes priority over individual `DB_*` vars when present and valid.

### Frontend - `frontend/`

Next.js 15 App Router. Pages live in `src/app/`:

| Route | Page |
|-------|------|
| `/` | Landing page (also the root of the mesa site; the equipe site rewrites `/` to `/equipe`) |
| `/entrar` | Team access: pick a post (Gestão with password, Cozinha without) |
| `/equipe` | Root of the team site (same screen as `/entrar`) |
| `/totem` | Customer ordering (public) |
| `/cozinha` | Kitchen display (no login) |
| `/admin` | Dashboard; `/admin/pedidos`, `/admin/mesas`, `/admin/cardapio`, `/admin/ia`, `/admin/personalizacao` |

`/categorias`, `/produtos`, `/mesas` only redirect to the admin pages.

**Data layer**: TanStack Query (staleTime 30 s) wraps all API calls. The axios client and per-resource API helpers are in [frontend/src/lib/api.ts](frontend/src/lib/api.ts). All TypeScript types are in [frontend/src/types/index.ts](frontend/src/types/index.ts). Public live counters (mesas, fila aberta) for entry screens: `lib/salao/usePulso.ts`.

**Layout**: `RootLayout` (fonts via `next/font`, self-hosted so the demo works offline) → `Providers` (QueryClient, Auth, Brand, Toaster). The admin shell is `components/AdminSidebar.tsx` (dark sidebar, drawer under 900px) inside `app/admin/layout.tsx` with `ExigeLogin`.

### Design system "Frequência"

Offwhite from the brand video, near-black ink, SF violet `#7b2eff` and mint `#00e0b8` as light, never as fill. Manrope (200 ↔ 800 contrast) + Instrument Serif italic for accent words + JetBrains Mono for numbers.

- CSS lives in `frontend/src/styles/`, imported in order by [globals.css](frontend/src/app/globals.css): `base.css` (tokens, type, video, motion) → `ui.css` (btn, field, badge, table, modal, segmented, markdown, mascot) → one file per area (`acesso`, `landing`, `shell`, `gestao`, `ia`, `cozinha`, `catalogo`, `totem`). Use the tokens (`--ink`, `--bone`, `--primary`, `--line`, `--r-*`, `--sh-*`); legacy aliases (`--text-primary`, `--border`…) still resolve.
- Brand assets: `components/marca/SFMark.tsx` (vector SF monogram, optional draw animation) and `components/marca/VideoGradiente.tsx` (`public/video/gradiente.mp4` + poster; pauses off-screen, static under reduced motion). `BrandLogo` uses the SF mark unless the account uploaded a logo.
- Landing: `components/landing/*` with GSAP + ScrollTrigger (`movimento.ts`: `useGsap`, `useRevelacoes` for `data-reveal="words|fade|mask|rule"`). An inline script in `app/layout.tsx` adds `html.motion` before paint to avoid flashes.
- White-label accent overrides `--primary` at runtime (`lib/brand/BrandContext.tsx`); primary buttons stay ink.

### Cérebro (vault Obsidian por conta)

`frontend/cerebro/` é um vault Obsidian que serve de memória de longo prazo da IA. Estrutura:

- `Sistema/` - conhecimento compartilhado do produto (todas as contas leem).
- `Contas/<slug>/` - cérebro isolado de cada conta: `Conta.md` (frontmatter com nome,
  segmento, `ia_nome`, `ia_tom`, accent), `Identidade.md`, `Diretrizes.md`, `Cardapio.md`,
  `Operacao.md` e `Memoria/AAAA-MM-DD.md` (append-only).
- `Templates/Conta/` - molde para uma conta nova.

O loader é [frontend/src/lib/ia/cerebro.ts](frontend/src/lib/ia/cerebro.ts) (server-only,
usa `fs`): localiza o vault via `CEREBRO_DIR` ou a partir do `cwd`, valida o slug
contra `^[a-z0-9][a-z0-9-]*$` (impede path traversal), lê na ordem
Conta → Identidade → Diretrizes → Cardapio → Operacao → últimas 5 memórias → notas de `Sistema/`
(só no modo admin; o totem recebe apenas nome e tom), corta em 12k
caracteres e cacheia 15s.

O motor principal é o Claude (`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, padrão `claude-sonnet-5-5`; Messages API com streaming). Ollama (`OLLAMA_URL`, `OLLAMA_MODEL`, padrão `qwen3.5:9b`) e Groq são contingências, com o assistente local por último.
O system prompt final é `persona (modo) + cérebro (conta) + snapshot (banco)`; em conflito
de preço/disponibilidade **vale o banco**. A conta ativa é `brand.accountId`
(localStorage), enviada como `conta` no POST de `/api/ia/chat`; a resposta traz o header
`X-Cerebro` com o slug usado. Se o slug não existir, a IA degrada para persona + snapshot.

| Rota | Função |
|------|--------|
| `POST /api/ia/chat` | Chat com cérebro da conta injetado |
| `GET /api/ia/contas` | Lista contas que têm cérebro no vault |
| (dados) | A IA de gestão recebe também `GET /api/v1/indicadores/historico/` (só staff): até um ano de vendas já somado no servidor (períodos fechados com comparação, mês a mês, dia da semana, horário, produtos em alta/queda, categorias, mesas). Perguntas de período simples ("receita da semana") saem direto disso em `rapido.ts` |
| `POST /api/ia/memoria` | Grava aprendizado no banco (`/api/v1/ia/memorias/`, só staff); volta no snapshot do modo admin |

Trocar de conta: **Admin → Personalização → Conta ativa**. Ensinar algo à IA:
**Admin → Assistente IA → Ensinar ao cérebro**.

### Dois sites publicados (mesmo código)

`NEXT_PUBLIC_SITE` escolhe o site no build (ver `frontend/src/lib/site.ts` e `frontend/src/middleware.ts`):

- `mesa` → https://smartfood-mesas.vercel.app (projeto Vercel `smart-food-tcc-4k2l`): a raiz é a landing page; o QR de cada mesa abre `/totem?mesa=N`; rotas da equipe redirecionam e os links da landing para a equipe usam `daEquipe()` (`NEXT_PUBLIC_EQUIPE_URL`, padrão o site da equipe).
- `equipe` → https://smartfood-equipe.vercel.app (projeto `smartfood-equipe`): a raiz mostra só **Cozinha** (sem login) e **Gestor** (com senha); `/totem` redireciona.
- sem valor: tudo junto (desenvolvimento local).

Histórico de demonstração: `python manage.py simular_historico [--dias 90]` gera vendas finalizadas dos dias anteriores (determinístico, chaves num namespace próprio; `--remover` apaga só esses pedidos). Para demonstração: `python manage.py simular_turno` cria um almoço em andamento (pedidos em todas as etapas, mesas ocupadas, faturamento do dia) pelas regras normais do sistema; `--reiniciar` refaz com tempos de espera frescos e só mexe nos pedidos que ele mesmo criou.

**Hospedagem (nov/2026): tudo na nuvem, nada depende do Mac.** A API roda na Vercel como função Python (projeto `smartfood-api`, pasta `backend/`, entrada [backend/api/index.py](backend/api/index.py), domínio fixo https://smartfood-tcc-api.vercel.app — `smartfood-api.vercel.app` é de outra conta) com Postgres Neon (`smartfood-db`, `DATABASE_URL` injetado pela integração). `settings.NA_VERCEL` liga o modo serverless: uploads em `/tmp` (não persistem; as fotos do cardápio vêm de `frontend/public`), estáticos sem manifesto. Não há WebSocket na Vercel: os sites usam `NEXT_PUBLIC_WS_URL=off` e `SalaoAoVivo` consulta `GET /api/v1/salao/pulso/` a cada 2,5 s (carimbo de mesas, pedidos e cardápio, sem dados) e invalida só o que mudou. Cards do cardápio usam `miniaturaUrl()` → `public/images/menu/mini/` (560 px); regenere as miniaturas ao trocar uma foto oficial. A IA na nuvem usa Claude quando `ANTHROPIC_API_KEY` está configurada, Groq como contingência e, por último, o assistente local (Ollama só no desenvolvimento). Para republicar a API ou reaplicar as variáveis: `sh scripts/nuvem.sh` (idempotente; só copia dados do SQLite se o Postgres estiver vazio). O antigo `scripts/publicar.sh` (túneis a partir do Mac) recusa rodar enquanto a API da nuvem responde.

`NEXT_PUBLIC_MESA_URL` faz o QR code gerado na gestão apontar para o site das mesas. A cozinha não tem login: `PermissaoPedido` libera sem token só `GET ?aberto=true` e avançar status (preparando/pronto/entregue); cancelar e o resto exigem a equipe. 

### Environment variables

See [.env.example](.env.example) for all required vars. Key frontend var: `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:8000/api/v1`).
