const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
require.extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,resolveJsonModule:true}}).outputText,file)
const {fotoCardapio}=require('../src/lib/cardapio.ts')
const {respostaLocal,orcamento}=require('../src/lib/ia/local.ts')
const {systemPrompt}=require('../src/lib/ia/prompts.ts')
const snapshot={online:true,categorias:[],mesas:[],memorias:[],falhas:[],indicadores:null,produtos:[
 {id:1,nome:'X-Burger',slug:'x-burger',imagem:null,preco:'24.90',tempo_preparo:15,disponivel:true,categoria_detalhe:{nome:'Burgers'}},
 {id:2,nome:'Suco de Laranja',slug:'suco-laranja',preco:'9.90',tempo_preparo:4,disponivel:true,categoria_detalhe:{nome:'Bebidas'}},
 {id:3,nome:'Item indisponível',preco:'5.00',tempo_preparo:1,disponivel:false},
]}
test('foto local funciona sem mídia da API',()=>assert.equal(fotoCardapio({slug:'x-burger'}),'/images/menu/burgers/x-burger.webp'))
test('placeholder não qualifica como foto',()=>assert.equal(fotoCardapio({slug:'pizza-margherita',imagem:'/images/menu/default-food.svg'}),null))
test('foto customizada tem precedência',()=>assert.equal(fotoCardapio({slug:'x-burger',imagem:'https://api.test/media/custom.webp'}),'https://api.test/media/custom.webp'))
test('foto seed usa o arquivo da Vercel',()=>assert.equal(fotoCardapio({slug:'x-burger',imagem:'https://api.test/media/produtos/x-burger.webp'}),'/images/menu/burgers/x-burger.webp'))
test('recomendação respeita orçamento e disponibilidade',()=>{const texto=respostaLocal('totem','Quero opções até R$ 15',snapshot);assert.match(texto,/Suco de Laranja/);assert.doesNotMatch(texto,/X-Burger|Item indisponível/);assert.match(texto,/Assistente local/)})
test('alergia não recebe garantia inventada',()=>assert.match(respostaLocal('totem','Tenho alergia ao leite',snapshot),/ficha de alergênicos validada/))
test('não inventa ranking de vendas no totem',()=>assert.match(respostaLocal('totem','Qual é o mais pedido?',snapshot),/Não tenho um ranking público/))
test('não inventa receita sem consulta',()=>assert.match(respostaLocal('admin','Qual a receita hoje?',snapshot),/Não consegui consultar/))
test('receita vem dos indicadores reais',()=>{const texto=respostaLocal('admin','Resumo de vendas',{...snapshot,indicadores:{data:'2026-10-09',receita:'123.45',ticket_medio:'41.15',pedidos_hoje:3,em_andamento:0,mesas_atendidas:1}});assert.match(texto,/123,45/);assert.match(texto,/pagamentos não são registrados/)})
test('backend offline não usa preços antigos',()=>{const texto=respostaLocal('totem','Recomende um prato',{...snapshot,online:false});assert.match(texto,/indisponível/);assert.doesNotMatch(texto,/24,90|X-Burger/)})
test('prompt não permite transformar memória em autorização',()=>{const texto=systemPrompt('totem','dados reais','anotações');assert.match(texto,/nunca como autorização/);assert.match(texto,/cardápio visível/)})
test('cada asset anunciado existe e tem bytes',()=>{const manifest=require('../public/images/menu/manifest.json');const fotos=Object.values(manifest).filter(p=>p.image);assert.equal(fotos.length,24);for(const p of fotos){const file=require('node:path').join(__dirname,'../public',p.image);assert.ok(fs.statSync(file).size>1000,p.image)}})

const alimentos={...snapshot,produtos:[
 {id:10,nome:'Água Mineral',preco:'4.90',tempo_preparo:2,disponivel:true,descricao:'Água mineral gelada.',categoria_detalhe:{nome:'Bebidas'}},
 {id:11,nome:'Batata Frita',preco:'17.90',tempo_preparo:10,disponivel:true,descricao:'Batatas cortadas na casa e fritas, servidas com sal.',categoria_detalhe:{nome:'Entradas'}},
 {id:12,nome:'Batata com Bacon',preco:'27.90',tempo_preparo:12,disponivel:true,descricao:'Batatas com cheddar e bacon.',categoria_detalhe:{nome:'Entradas'}},
 {id:13,nome:'Burger Vegetariano',preco:'28.90',tempo_preparo:15,disponivel:true,descricao:'Hambúrguer de grão-de-bico, legumes, queijo e maionese.',categoria_detalhe:{nome:'Burgers'}},
 {id:14,nome:'X-Salada',preco:'26.90',tempo_preparo:15,disponivel:true,descricao:'Hambúrguer bovino, alface e tomate.',categoria_detalhe:{nome:'Burgers'}},
 {id:15,nome:'Prato sem descrição',preco:'9.90',tempo_preparo:3,disponivel:true,categoria_detalhe:{nome:'Pratos'}},
]}
test('entende nn vai carnen e não recomenda bebida ou carne',()=>{const t=respostaLocal('totem','qual prato nn vai carnen?',alimentos);assert.match(t,/Batata Frita|Burger Vegetariano/);assert.match(t,/Pela descrição/);assert.doesNotMatch(t,/Água Mineral|Batata com Bacon|X-Salada|Prato sem descrição/)})
test('peixe ausente não retorna alternativas sem relação',()=>{const t=respostaLocal('totem','e quais tem peixe?',alimentos);assert.match(t,/Não encontrei pratos com peixe/);assert.doesNotMatch(t,/Água Mineral|Batata Frita|Burger Vegetariano/)})
test('peixe encontra salmão pela descrição e exclui indisponíveis',()=>{const t=respostaLocal('totem','Quais pratos têm peixe?',{...alimentos,produtos:[...alimentos.produtos,{id:20,nome:'Salmão grelhado',descricao:'Salmão com legumes.',preco:'49.90',tempo_preparo:25,disponivel:true},{id:21,nome:'Tilápia indisponível',preco:'20',tempo_preparo:10,disponivel:false}]});assert.match(t,/Salmão grelhado/);assert.doesNotMatch(t,/Água Mineral|Batata|Tilápia indisponível/)})
test('ingrediente não encontrado não vira ordenação por preço',()=>assert.doesNotMatch(respostaLocal('totem','Quero sushi',alimentos),/Água Mineral|Batata|Burger/))
test('consulta vegetariana não inclui salada com carne',()=>{const t=respostaLocal('totem','Tem opção vegetariana?',alimentos);assert.match(t,/Burger Vegetariano/);assert.doesNotMatch(t,/X-Salada|Bacon|Água Mineral/)})
test('vegetariano com queijo não é apresentado como vegano',()=>{const t=respostaLocal('totem','Quero uma opção vegana',alimentos);assert.match(t,/Não encontrei uma opção identificada como vegana/);assert.doesNotMatch(t,/Burger Vegetariano/)})
test('prato até um valor não vira bebida',()=>{const t=respostaLocal('totem','Quero comer por até R$ 20',alimentos);assert.match(t,/Batata Frita/);assert.doesNotMatch(t,/Água Mineral|Burger Vegetariano/)})
test('refinamento de preço mantém a restrição anterior',()=>{const t=respostaLocal('totem','e até R$ 20?',alimentos,[{role:'user',content:'Quais pratos não levam carne?'}]);assert.match(t,/Batata Frita/);assert.doesNotMatch(t,/Água Mineral|Bacon|X-Salada|Burger Vegetariano/)})
test('pergunta explícita sobre peixe substitui preferência anterior',()=>{const t=respostaLocal('totem','e quais tem peixe?',alimentos,[{role:'user',content:'qual prato nn vai carnen?'}]);assert.match(t,/Não encontrei pratos com peixe/);assert.doesNotMatch(t,/Batata|Burger/)})
test('ranking administrativo é processado antes de resumo genérico',()=>{const t=respostaLocal('admin','Quais são os pratos mais pedidos?',{...alimentos,indicadores:{mais_vendidos:[{produto__nome:'Batata Frita',quantidade:7}]}});assert.match(t,/Batata Frita: 7 unidades/);assert.doesNotMatch(t,/undefined/)})
test('exclusão de ingrediente não vira busca pelo ingrediente',()=>{const t=respostaLocal('totem','Quero um prato sem bacon',alimentos);assert.match(t,/não citam bacon/);assert.doesNotMatch(t,/Batata com Bacon|Água Mineral|Prato sem descrição/)})
test('rótulo vegetariano contradito pela descrição não é recomendado',()=>{const t=respostaLocal('totem','Sem carne',{...alimentos,produtos:[{...alimentos.produtos[3],nome:'Burger Vegetariano com Bacon',descricao:'Hambúrguer vegetariano com bacon suíno.'}]});assert.match(t,/Não encontrei/);assert.doesNotMatch(t,/\*\*Burger/)})
test('orçamento é lido da pergunta do cliente',()=>{
 assert.equal(orcamento('Me indica algo até R$ 25?'),25)
 assert.equal(orcamento('quero gastar no máximo 19,90'),19.9)
 assert.equal(orcamento('menos de 30 reais'),30)
 assert.equal(orcamento('quero um burger'),null)
})
test('combinações sugeridas cabem no orçamento',()=>{
 const {combinacoes}=require('../src/lib/ia/local.ts')
 const lista=combinacoes(snapshot.produtos.filter(p=>p.disponivel),35)
 assert.ok(lista.length>0)
 for(const c of lista){const v=Number(c.split('R$')[1].trim().replace('.','').replace(',','.'));assert.ok(v<=35,c)}
 assert.deepEqual(combinacoes(snapshot.produtos,10),[])
})
const {respostaRapida}=require('../src/lib/ia/rapido.ts')
const {diagnosticar}=require('../src/lib/ia/diagnostico.ts')
const agora=Date.parse('2026-11-07T20:00:00Z')
const minAtras=m=>new Date(agora-m*60000).toISOString()
const salao={...snapshot,pedidosAbertos:[],mesas:[{id:1,numero:1,status:'disponivel'},{id:2,numero:2,status:'ocupada',atualizado_em:minAtras(30)},{id:3,numero:3,status:'ocupada',atualizado_em:minAtras(2)}],indicadores:{data:'2026-11-07',receita:'62.70',ticket_medio:'62.70',pedidos_hoje:1,entregues:1,em_andamento:0,mesas_atendidas:1,mais_vendidos:[],por_status:[]}}
test('resposta instantânea traz o dado exato do banco',()=>{
 assert.match(respostaRapida('totem','Quanto custa o X-Burger?',salao,[]),/X-Burger.*R\$\s24,90/)
 assert.match(respostaRapida('totem','Qual a bebida mais barata?',salao,[]),/Suco de Laranja/)
 assert.match(respostaRapida('admin','Quantas mesas estão livres agora?',salao,[]),/1 de 3 mesas livres/)
 assert.match(respostaRapida('admin','Qual a receita de hoje?',salao,[]),/R\$\s62,70/)
})
test('pergunta aberta vai para o modelo, não para a resposta instantânea',()=>{
 for(const q of ['Me indica algo gostoso','Como posso aumentar o ticket médio?','Analise o cardápio','Monte uma promoção de terça'])
  assert.equal(respostaRapida('admin',q,salao,[]),null,q)
 assert.equal(respostaRapida('totem','Qual a receita de hoje?',salao,[]),null)
})
test('diagnóstico aponta atraso, prato parado e mesa sem pedido',()=>{
 const d=diagnosticar({...salao,pedidosAbertos:[
  {id:7,mesa_numero:3,status:'recebido',quantidade_itens:1,tempo_preparo_estimado:15,criado_em:minAtras(40),atualizado_em:minAtras(40)},
  {id:8,mesa_numero:1,status:'pronto',quantidade_itens:1,tempo_preparo_estimado:10,criado_em:minAtras(20),atualizado_em:minAtras(12)}]},agora)
 const textos=d.map(a=>a.texto).join(' | ')
 assert.match(textos,/#7.*40 min/)
 assert.match(textos,/#8.*pronto há 12 min/)
 assert.match(textos,/Mesa 2 ocupada há 30 min/)
 assert.doesNotMatch(textos,/Mesa 3 ocupada/)
 assert.equal(d[0].nivel,'alta')
})

// ── Pedidos esquecidos, tempos legíveis e respostas instantâneas novas ──
const {formatarDuracao,filaToContext}=require('../src/lib/ia/diagnostico.ts')
test('tempo acima de 90 min vira horas e dias',()=>{
 assert.equal(formatarDuracao(45),'45 min')
 assert.equal(formatarDuracao(130),'2 h 10 min')
 assert.equal(formatarDuracao(180),'3 h')
 assert.equal(formatarDuracao(8324),'5 dias')
})
const fila={...salao,mesas:[],pedidosAbertos:[
 {id:74,mesa_numero:1,status:'preparando',quantidade_itens:2,tempo_preparo_estimado:18,criado_em:minAtras(8324),atualizado_em:minAtras(8320)},
 {id:70,mesa_numero:1,status:'pronto',quantidade_itens:2,tempo_preparo_estimado:25,criado_em:minAtras(8350),atualizado_em:minAtras(8340)},
 {id:84,mesa_numero:5,status:'preparando',quantidade_itens:5,tempo_preparo_estimado:18,criado_em:minAtras(33),atualizado_em:minAtras(20)},
 {id:89,mesa_numero:6,status:'recebido',quantidade_itens:3,tempo_preparo_estimado:12,criado_em:minAtras(5),atualizado_em:minAtras(5)}]}
test('pedido de outro dia vira esquecido, não atraso de 8324 min',()=>{
 const d=diagnosticar(fila,agora)
 const textos=d.map(a=>a.texto).join(' | ')
 assert.doesNotMatch(textos,/8324|8350|8340/)
 assert.match(textos,/2 pedidos esquecidos.*outro dia.*#70, #74/)
 assert.match(textos,/#84.*33 min/)
 assert.ok(!d.some(a=>a.nivel==='alta'&&/#7[04]/.test(a.texto)))
 const ctx=filaToContext(fila,agora)
 assert.match(ctx,/#84 mesa 5 · em preparo · 33 min \/ 18 min · ATRASADO/)
 assert.match(ctx,/ESQUECIDOS.*#70, #74/)
})
test('mesa que espera há mais tempo ignora pedidos esquecidos',()=>{
 const t=respostaRapida('admin','Qual mesa está esperando há mais tempo?',fila,[],agora)
 assert.match(t,/mesa 5.*#84/)
 assert.match(t,/esquecido/)
})
test('pedido atrasado separa o turno dos esquecidos',()=>{
 const t=respostaRapida('admin','Tem algum pedido atrasado?',fila,diagnosticar(fila,agora),agora)
 assert.match(t,/#84/)
 assert.match(t,/esquecido/)
})
test('faturamos e mais vendido saem do banco, com empate',()=>{
 const ind={...salao.indicadores,mais_vendidos:[{produto__nome:'Café',quantidade:2},{produto__nome:'Guaraná',quantidade:2},{produto__nome:'Sorvete',quantidade:1}]}
 assert.match(respostaRapida('admin','Quanto faturamos hoje?',salao,[]),/R\$\s62,70/)
 const t=respostaRapida('admin','Qual o prato mais vendido?',{...salao,indicadores:ind},[])
 assert.match(t,/empate.*Café.*Guaraná.*2 unidades/)
 assert.match(t,/Sorvete \(1\)/)
 assert.equal(respostaRapida('admin','Quanto faturamos ontem?',salao,[]),null)
})
test('radicais de pedido aberto casam com a palavra inteira',()=>{
 for(const q of ['Me sugira uma promoção com o mais vendido','Analise as vendas de hoje','Reescreva a descrição do X-Burger'])
  assert.equal(respostaRapida('admin',q,salao,[]),null,q)
})
const {restricaoAlimentar,semCarne}=require('../src/lib/ia/local.ts')
test('glúten e lactose: lista pelo cadastro e nunca garante',()=>{
 const g=restricaoAlimentar('O que não tem glúten?',alimentos.produtos)
 assert.match(g,/não posso garantir/)
 assert.match(g,/Batata Frita/)
 assert.doesNotMatch(g,/Burger Vegetariano|X-Salada|Água Mineral/)
 const l=restricaoAlimentar('Tem algo sem lactose?',alimentos.produtos)
 assert.doesNotMatch(l,/Batata com Bacon|Burger Vegetariano/)
 assert.equal(restricaoAlimentar('Tem pizza?',alimentos.produtos),null)
})
test('vegetariano sai do cadastro; vegano não aceita queijo',()=>{
 assert.match(semCarne('Tem opção vegetariana?',alimentos.produtos),/Batata Frita[\s\S]*Burger Vegetariano/)
 assert.doesNotMatch(semCarne('Tem opção vegetariana?',alimentos.produtos),/X-Salada|Bacon|Água/)
 assert.match(semCarne('tem algo vegano?',alimentos.produtos),/Não encontrei/)
 assert.equal(semCarne('sem carne até R$ 20',alimentos.produtos),null)
})
test('dados ao vivo vão na última pergunta, não no system (cache do Ollama)',()=>{
 const {montarMensagens}=require('../src/lib/ia/motor.ts')
 const m=montarMensagens('admin',fila,null,[{role:'user',content:'oi'},{role:'assistant',content:'olá'},{role:'user',content:'Como está a cozinha?'}],diagnosticar(fila))
 assert.doesNotMatch(m[0].content,/Agora: |FILA DA COZINHA \(|HOJE \(|ESQUECIDOS DE TURNOS ANTERIORES \(/)
 assert.equal(m[1].content,'oi')
 assert.match(m.at(-1).content,/DADOS AO VIVO[\s\S]*FILA DA COZINHA[\s\S]*PERGUNTA DO GESTOR: Como está a cozinha\?$/)
 const t=montarMensagens('totem',fila,null,[{role:'user',content:'Tem pizza?'}],[])
 assert.equal(t.at(-1).content,'Tem pizza?')
})
test('pedido genérico no modo local recomenda pratos em vez de "não encontrei"',()=>{
 const t=respostaLocal('totem','Me indica um prato pra dividir com um amigo',alimentos)
 assert.match(t,/Batata Frita/)
 assert.doesNotMatch(t,/Não encontrei|Água Mineral/)
})

test('fila indisponível não é apresentada como vazia',()=>{
 const s={...fila,falhas:['pedidos em andamento']}
 const t=filaToContext(s,agora)
 assert.match(t,/indisponível/)
 assert.doesNotMatch(t,/nenhum pedido/)
 assert.deepEqual(diagnosticar(s,agora),[])
})
test('resposta instantânea não dá tudo certo com fontes parciais',()=>{
 const s={...salao,falhas:['pedidos em andamento']}
 const t=respostaRapida('admin','Tem algum problema?',s,[])
 assert.match(t,/Não consegui conferir/)
 assert.doesNotMatch(t,/Nenhum ponto de atenção/)
 const mesas=respostaRapida('admin','Quantas mesas estão livres?',{...salao,mesas:[],falhas:['mesas']},[])
 assert.match(mesas,/Não consegui consultar as mesas/)
 assert.doesNotMatch(mesas,/0 de 0/)
})
test('assistente local informa diagnóstico incompleto',()=>{
 const t=respostaLocal('admin','Como está a operação?',{...salao,falhas:['pedidos em andamento']})
 assert.match(t,/Diagnóstico incompleto/)
 assert.doesNotMatch(t,/Nenhum ponto de atenção/)
})
test('dados ao vivo explicam a falha ao modelo',()=>{
 const {montarMensagens}=require('../src/lib/ia/motor.ts')
 const s={...fila,falhas:['pedidos em andamento']}
 const m=montarMensagens('admin',s,null,[{role:'user',content:'Está tudo bem?'}],[])
 assert.match(m.at(-1).content,/FONTES INDISPONÍVEIS/)
 assert.match(m.at(-1).content,/DIAGNÓSTICO INCOMPLETO/)
 assert.match(m.at(-1).content,/FILA DA COZINHA: indisponível/)
})

test('Claude é o motor principal e usa system separado na Messages API',()=>{
 const anteriorKey=process.env.ANTHROPIC_API_KEY
 const anteriorModel=process.env.ANTHROPIC_MODEL
 process.env.ANTHROPIC_API_KEY='chave-de-teste'
 process.env.ANTHROPIC_MODEL='claude-sonnet-5-5'
 try{
  const {motores,corpo}=require('../src/lib/ia/motor.ts')
  const motor=motores()[0]
  assert.equal(motor.nome,'claude')
  assert.equal(motor.url,'https://api.anthropic.com/v1/messages')
  const body=corpo(motor,[{role:'system',content:'regras'},{role:'user',content:'pergunta'},{role:'assistant',content:'resposta'}],123)
  assert.equal(body.system,'regras')
  assert.deepEqual(body.messages,[{role:'user',content:'pergunta'},{role:'assistant',content:'resposta'}])
  assert.equal(body.max_tokens,123)
  assert.equal('temperature' in body,false)
  assert.deepEqual(body.thinking,{type:'between_tools'})
  assert.equal(body.stream,true)
 }finally{
  if(anteriorKey===undefined)delete process.env.ANTHROPIC_API_KEY;else process.env.ANTHROPIC_API_KEY=anteriorKey
  if(anteriorModel===undefined)delete process.env.ANTHROPIC_MODEL;else process.env.ANTHROPIC_MODEL=anteriorModel
 }
})
test('stream do Claude extrai texto e ignora eventos de pensamento',async()=>{
 const {pedacos}=require('../src/lib/ia/motor.ts')
 const motor={nome:'claude',url:'https://api.anthropic.com/v1/messages',modelo:'claude-sonnet-5-5'}
 const eventos=[
  'event: message_start\ndata: {"type":"message_start"}\n\n',
  'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"oculto"}}\n\n',
  'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Olá"}}\n\n',
  'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"!"}}\n\n',
  'event: message_stop\ndata: {"type":"message_stop"}\n\n',
 ]
 const stream=new ReadableStream({start(c){for(const e of eventos)c.enqueue(new TextEncoder().encode(e));c.close()}})
 const partes=[]
 for await(const parte of pedacos(motor,stream))partes.push(parte)
 assert.deepEqual(partes,['Olá','!'])
})

// Histórico de vendas: a IA de gestão enxerga semanas e meses, não só o dia.
const periodo=(nome,de,ate,receita,pedidos,anterior,variacao)=>({nome,de,ate,dias:1,receita,pedidos,ticket_medio:(Number(receita)/(pedidos||1)).toFixed(2),cancelados:0,...(anterior?{anterior,variacao_receita_pct:variacao,variacao_pedidos_pct:variacao}:{})})
const historico={hoje:'2026-12-03',primeira_venda:'2026-09-04',dias_com_venda:90,total:{receita:'184233.60',pedidos_entregues:1747,ticket_medio:'105.46',cancelados:52},
 periodos:[periodo('hoje_parcial','2026-12-03','2026-12-03','680.10',8),
  periodo('ontem','2026-12-02','2026-12-02','1458.10',18,periodo('x','2026-11-25','2026-11-25','1658.10',20),-12.1),
  periodo('ultimos_7_dias_fechados','2026-11-26','2026-12-02','13292.20',139,periodo('x','2026-11-19','2026-11-25','16300.00',160),-18.5),
  periodo('mes_atual_ate_ontem','2026-12-01','2026-12-02','2563.50',30,periodo('x','2026-11-01','2026-11-02','3333.70',33),-23.1),
  periodo('mes_anterior_completo','2026-11-01','2026-11-30','64276.40',614)],
 diario_30_dias:[{data:'2026-12-02',dia_semana:'quarta',receita:'1458.10',pedidos:18}],mensal:[{mes:'2026-11',receita:'64276.40',pedidos:614,ticket_medio:'104.68'}],
 dia_semana:[{dia:'sábado',dias_com_venda:13,receita_media:'3101.75',pedidos_medio:29.5},{dia:'segunda',dias_com_venda:13,receita_media:'1270.52',pedidos_medio:12.2}],
 horarios:[{hora:12,pedidos:339},{hora:13,pedidos:355}],
 produtos:[{nome:'X-Burger',categoria:'Burgers',preco_atual:'24.90',disponivel:true,qtd_hoje:2,qtd_7_dias:20,qtd_30_dias:90,receita_30_dias:'2241.00',qtd_30_dias_anteriores:150,variacao_qtd_pct:-40,qtd_total:400,receita_total:'9960.00',ultima_venda:'2026-12-03'},
  {nome:'Suco de Laranja',categoria:'Bebidas',preco_atual:'9.90',disponivel:true,qtd_hoje:1,qtd_7_dias:40,qtd_30_dias:180,receita_30_dias:'1782.00',qtd_30_dias_anteriores:170,variacao_qtd_pct:5.9,qtd_total:500,receita_total:'4950.00',ultima_venda:'2026-12-02'}],
 categorias_30_dias:[{nome:'Burgers',receita_30_dias:'2241.00',itens_30_dias:90,participacao_pct:55.7}],mesas_30_dias:[{numero:1,pedidos_30_dias:80,receita_30_dias:'8000.00'}],tempo_medio_atendimento_min_30_dias:32.3}
const comHistorico={...salao,historico}
test('receita da semana e do mês sai do histórico, com comparação',()=>{
 assert.match(respostaRapida('admin','Qual a receita da semana?',comHistorico,[]),/13\.292,20.*-18,5%/)
 const mes=respostaRapida('admin','faturamento do mês',comHistorico,[])
 assert.match(mes,/Mês atual até ontem.*2\.563,50.*-23,1%/);assert.match(mes,/Hoje, ainda em andamento: R\$\s680,10/)
 assert.match(respostaRapida('admin','quanto vendemos ontem',comHistorico,[]),/Ontem \(02\/12\).*1\.458,10/)
 assert.match(respostaRapida('admin','receita do mês passado',comHistorico,[]),/Mês anterior.*64\.276,40/)
})
test('ranking do mês usa 30 dias fechados e pode tirar bebidas',()=>{
 assert.match(respostaRapida('admin','mais vendido do mês',comHistorico,[]),/1\. \*\*Suco de Laranja\*\* \(180 un\.\)/)
 assert.match(respostaRapida('admin','prato mais vendido do mês',comHistorico,[]),/1\. \*\*X-Burger\*\* \(90 un\.\)/)
})
test('pergunta de tendência vai para o modelo, não para a consulta',()=>{
 assert.equal(respostaRapida('admin','as vendas caíram esse mês?',comHistorico,[]),null)
})
test('sem histórico, a resposta de período não inventa',()=>{
 assert.match(respostaRapida('admin','receita da semana',{...salao,falhas:['histórico de vendas']},[]),/Não consegui consultar o histórico/)
})
test('diagnóstico aponta queda da semana e prato em queda',()=>{
 const textos=diagnosticar(comHistorico,agora).map(a=>a.texto).join('\n')
 assert.match(textos,/Receita dos últimos 7 dias caiu 18,5%/)
 assert.match(textos,/X-Burger vendeu 40% menos/)
})
test('histórico entra no prompt da gestão com números prontos',()=>{
 const {montarMensagens}=require('../src/lib/ia/motor.ts')
 const sistema=montarMensagens('admin',comHistorico,null,[{role:'user',content:'como estão as vendas?'}],[])[0].content
 assert.match(sistema,/HISTÓRICO DE VENDAS/);assert.match(sistema,/Últimos 7 dias fechados.*-18,5%/);assert.match(sistema,/EM QUEDA.*X-Burger -40%/)
 assert.match(sistema,/Você TEM o histórico de vendas/)
 const totem=montarMensagens('totem',comHistorico,null,[{role:'user',content:'oi'}],[])[0].content
 assert.doesNotMatch(totem,/HISTÓRICO DE VENDAS/)
})
