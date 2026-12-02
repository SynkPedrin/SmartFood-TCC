# SmartFood

Gestão de pedidos para restaurantes, com cardápio do cliente, fila da cozinha e painel administrativo. Revisão de entrega em 09/10/2026.

## Executar a apresentação local

Requer Python 3.12 ou superior e Node 22 ou superior.

```sh
sh scripts/apresentacao.sh
```

Site: http://127.0.0.1:3100. API: http://127.0.0.1:8100/api/v1. Login: admin. A senha gerada fica no campo DEMO_PASSWORD de `backend/.env` e não aparece em logs. O script não redefine credenciais de um admin já existente.

Publicação atual: `sh scripts/nuvem.sh` envia a API para a Vercel com Postgres Neon e publica os dois frontends a partir do código local. Mesas: https://smartfood-mesas.vercel.app. Equipe: https://smartfood-equipe.vercel.app. A IA usa Claude Sonnet 5.5 na nuvem, com Groq e Ollama como contingências. Detalhes em `docs/07-implantacao.md`.

O cardápio oficial tem 24 itens em 6 categorias, todos com foto específica. Os 30 itens que não tinham foto saíram do cardápio: o `seed_menu` os apaga de bancos já populados e, se algum já tiver sido vendido, apenas o deixa indisponível para preservar o histórico. Produtos cadastrados depois sem foto funcional continuam ocultos do cliente até receberem imagem.

## O que mudou

Interface de entrada, cardápio e dashboard refeita; busca e ordenação; carrinho com revisão; acompanhamento do preparo; navegação no celular; QR por mesa; upload de fotos; marca salva no banco. Pedidos começam recebidos e usam chave de tentativa para evitar duplicação. Receita e ticket são agregados no servidor. Sessões expiram e o WebSocket usa ticket temporário.

O assistente consulta dados reais da API e gera as respostas com o Ollama (padrão `qwen3.5:9b`, configurado por `OLLAMA_URL` e `OLLAMA_MODEL`), com a Groq como reserva opcional. Sem motor disponível, o assistente local se identifica e responde consultas de cardápio e operação. Novas memórias exigem administrador e persistem no banco. Uma instalação atende um restaurante.

## Validação

64 testes do backend e 45 do assistente/cardápio passaram. O build de produção, a auditoria de dependências e a integração local foram executados. Confira o resultado em [análise e entrega](docs/09-auditoria-rap-e-entrega.md) e [evidência de integração](docs/evidencias/smoke.json).

```sh
cd backend
.venv/bin/python manage.py test
```

```sh
cd frontend
npm test
npm run lint
npm run typecheck
npm run build
```

## Vercel e produção

Atualize primeiro o backend com as migrações e depois faça o novo deploy do frontend, com Root Directory `frontend`. Variáveis, HTTPS, banco, mídia persistente e Docker de produção estão em [implantação](docs/07-implantacao.md).

Em 30/11/2026, a API, os dois sites, o login administrativo e a IA pública pelo Claude foram verificados online; o fluxo completo de escrita e a IA pelo Ollama foram validados localmente. As imagens Docker de produção compilaram. As correções desta revisão foram publicadas na API e nos dois frontends, cujos builds registraram Next.js 15.5.29. Não houve teste de carga, penetração nem execução integrada da stack PostgreSQL/Redis em Docker.

## Defesa

[ roteiro e perguntas da banca](docs/10-roteiro-defesa.md). Os slides estão em `output/SmartFood-Defesa-TCC.pptx`. Pagamento, emissão fiscal, estoque e múltiplas unidades ficam fora do escopo. Revise dados oficiais da banca, capturas de tela, referências e vídeos com os autores.
