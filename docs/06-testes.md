# Testes e evidências

Revisão de 30/11/2026. O backend tem 64 testes de pedidos, autenticação, entrega e segurança. O frontend tem 45 testes de foto, assistente local, respostas instantâneas, diagnóstico e tratamento de dados parciais.

## Backend

```sh
cd backend
.venv/bin/python manage.py test
```

Os testes cobrem estado inicial obrigatório, fluxo de etapas, preço congelado, mesa ocupada/liberada, item indisponível, pedido vazio, quantidade limitada, idempotência, bloqueio da alteração de itens e mesa, preservação do histórico, autorização da IA, isolamento da instalação, limites de chamada, memória persistente e autoria, marca persistente, indicadores além da primeira página, expiração de token e ticket WebSocket de uso único.

O teste de indicadores cria 25 pedidos entregues e um cancelado, confirmando receita de R$ 500,00 e ticket médio de R$ 20,00. Esses valores pertencem à fixture de teste, sem representar vendas do restaurante.

## Frontend e assistente

```sh
cd frontend
npm test
npm run lint
npm run typecheck
npm run build
```

Os 45 testes confirmam resolução das 24 fotos, recomendações por orçamento e restrições, regras do prompt, consultas instantâneas, diagnóstico da operação, separação de pedidos esquecidos e recusa de falso "tudo dentro do esperado" quando uma fonte falha.

As respostas livres do provedor externo não são avaliadas por esses testes. Em 30/11/2026, uma pergunta real no totem público foi respondida pelo Claude Sonnet 5.5 com dados e cérebro carregados. A integração local com Claude também foi validada; Ollama e Groq foram verificados como contingências. A interface foi inspecionada no navegador, sem suíte automatizada de navegador.

## Integração executada

`node scripts/smoke.mjs` roda somente no ambiente local de apresentação e cria/conclui um pedido real. O resultado com data e verificações está em `evidencias/smoke.json`. O script confirma acesso da IA, pedido sem duplicação, todas as etapas, mesa liberada, receita, memória relida no banco, consultas locais de assistente e handshake WebSocket autenticado.

## Limitações

A API, os dois sites e o login administrativo foram verificados online sem escrita de pedidos. As imagens Docker de produção compilaram; a subida integrada PostgreSQL/Redis não foi executada. Não houve teste de carga nem teste de penetração.
