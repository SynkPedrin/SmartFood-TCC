"""Histórico de vendas para a gestão e para a IA.

Tudo calculado aqui, no servidor, a partir dos pedidos: o modelo de linguagem
recebe números prontos (somas, médias, variações) e só interpreta. Receita conta
apenas pedidos entregues, pelo preço congelado no item; o dia de um pedido é o
dia local (Brasília) em que foi criado.
"""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone

from apps.mesas.models import Mesa
from apps.pedidos.models import ItemPedido, Pedido
from apps.produtos.models import Produto

#: Janela analisada. Um ano cobre comparações mensais e sazonalidade sem pesar.
DIAS_ANALISADOS = 365

DIAS_SEMANA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]

ZERO = Decimal("0.00")


def _dinheiro(v: Decimal) -> str:
    return str(v.quantize(Decimal("0.01")))


def _variacao(atual: Decimal, anterior: Decimal):
    """Variação percentual com uma casa; None quando não há base para comparar."""
    if not anterior:
        return None
    return float(((atual - anterior) / anterior * 100).quantize(Decimal("0.1")))


def _inicio_mes_anterior(d: date) -> date:
    return (d.replace(day=1) - timedelta(days=1)).replace(day=1)


def calcular_historico(hoje: date | None = None) -> dict:
    hoje = hoje or timezone.localdate()
    inicio = hoje - timedelta(days=DIAS_ANALISADOS - 1)
    tz = timezone.get_current_timezone()
    desde = timezone.make_aware(datetime.combine(inicio, time.min), tz)

    # Duas consultas no total: pedidos da janela e itens dos pedidos entregues.
    pedidos = list(
        Pedido.objects.filter(criado_em__gte=desde)
        .values("id", "status", "criado_em", "atualizado_em", "mesa__numero")
    )
    itens = list(
        ItemPedido.objects.filter(pedido__criado_em__gte=desde, pedido__status=Pedido.Status.ENTREGUE)
        .values("pedido_id", "produto_id", "quantidade", "preco_unitario")
    )

    dia_do_pedido = {}
    entregues = {}
    cancelados_por_dia = defaultdict(int)
    pedidos_por_hora = defaultdict(int)
    duracoes_30 = []
    for p in pedidos:
        local = timezone.localtime(p["criado_em"], tz)
        dia_do_pedido[p["id"]] = local.date()
        if p["status"] == Pedido.Status.ENTREGUE:
            entregues[p["id"]] = p
            pedidos_por_hora[local.hour] += 1
            if 1 <= (hoje - local.date()).days <= 30:
                minutos = (p["atualizado_em"] - p["criado_em"]).total_seconds() / 60
                # Entrega registrada horas depois (pedido finalizado no dia seguinte) distorce a média.
                if 0 < minutos <= 180:
                    duracoes_30.append(minutos)
        elif p["status"] == Pedido.Status.CANCELADO:
            cancelados_por_dia[local.date()] += 1

    receita_dia = defaultdict(lambda: ZERO)
    pedidos_dia = defaultdict(set)
    por_produto_dia = defaultdict(lambda: defaultdict(lambda: [0, ZERO]))  # produto -> dia -> [qtd, receita]
    receita_mesa_30 = defaultdict(lambda: ZERO)
    pedidos_mesa_30 = defaultdict(set)
    for it in itens:
        dia = dia_do_pedido.get(it["pedido_id"])
        if dia is None:
            continue
        valor = it["preco_unitario"] * it["quantidade"]
        receita_dia[dia] += valor
        pedidos_dia[dia].add(it["pedido_id"])
        celula = por_produto_dia[it["produto_id"]][dia]
        celula[0] += it["quantidade"]
        celula[1] += valor
        if 1 <= (hoje - dia).days <= 30:
            mesa = entregues[it["pedido_id"]]["mesa__numero"]
            receita_mesa_30[mesa] += valor
            pedidos_mesa_30[mesa].add(it["pedido_id"])

    def periodo(nome: str, de: date, ate: date) -> dict:
        receita = sum((v for d, v in receita_dia.items() if de <= d <= ate), ZERO)
        n = sum(len(s) for d, s in pedidos_dia.items() if de <= d <= ate)
        cancel = sum(v for d, v in cancelados_por_dia.items() if de <= d <= ate)
        return {
            "nome": nome,
            "de": str(de),
            "ate": str(ate),
            "dias": (ate - de).days + 1,
            "receita": _dinheiro(receita),
            "pedidos": n,
            "ticket_medio": _dinheiro(receita / n) if n else "0.00",
            "cancelados": cancel,
            "_receita": receita,
            "_pedidos": n,
        }

    def comparar(atual: dict, anterior: dict) -> dict:
        atual["anterior"] = {k: v for k, v in anterior.items() if not k.startswith("_")}
        atual["variacao_receita_pct"] = _variacao(atual["_receita"], anterior["_receita"])
        atual["variacao_pedidos_pct"] = _variacao(Decimal(atual["_pedidos"]), Decimal(anterior["_pedidos"]))
        return atual

    # Comparações só com dias fechados: o dia de hoje ainda está em andamento e
    # puxaria qualquer média para baixo ("as vendas caíram 50%" às 11h da manhã).
    ontem = hoje - timedelta(days=1)
    ini_mes = hoje.replace(day=1)
    ini_mes_ant = _inicio_mes_anterior(hoje)
    um = timedelta(days=1)
    periodos = [
        periodo("hoje_parcial", hoje, hoje),
        comparar(periodo("ontem", ontem, ontem), periodo("mesmo_dia_semana_passada", ontem - timedelta(days=7), ontem - timedelta(days=7))),
        comparar(periodo("ultimos_7_dias_fechados", hoje - timedelta(days=7), ontem), periodo("7_dias_anteriores", hoje - timedelta(days=14), hoje - timedelta(days=8))),
        comparar(periodo("ultimos_30_dias_fechados", hoje - timedelta(days=30), ontem), periodo("30_dias_anteriores", hoje - timedelta(days=60), hoje - timedelta(days=31))),
    ]
    if hoje.day > 1:
        # Mês corrente até ontem contra o mesmo trecho (dia 1 até o mesmo dia) do mês anterior.
        fim_trecho = min(ini_mes_ant + (ontem - ini_mes), ini_mes - um)
        periodos.append(comparar(periodo("mes_atual_ate_ontem", ini_mes, ontem), periodo("mesmo_trecho_mes_anterior", ini_mes_ant, fim_trecho)))
    periodos.append(periodo("mes_anterior_completo", ini_mes_ant, ini_mes - um))
    periodos.append(periodo("mes_retrasado_completo", _inicio_mes_anterior(ini_mes_ant), ini_mes_ant - um))
    for p in periodos:
        p.pop("_receita")
        p.pop("_pedidos")

    # Série diária dos últimos 30 dias (inclui dias sem venda, que também são informação).
    diario = []
    for n in range(29, -1, -1):
        d = hoje - timedelta(days=n)
        qtd = len(pedidos_dia.get(d, ()))
        diario.append({"data": str(d), "dia_semana": DIAS_SEMANA[d.weekday()], "receita": _dinheiro(receita_dia.get(d, ZERO)), "pedidos": qtd})

    mensal = defaultdict(lambda: [ZERO, 0])
    for d, v in receita_dia.items():
        mensal[d.strftime("%Y-%m")][0] += v
        mensal[d.strftime("%Y-%m")][1] += len(pedidos_dia[d])
    mensal_lista = [
        {"mes": m, "receita": _dinheiro(v), "pedidos": n, "ticket_medio": _dinheiro(v / n) if n else "0.00"}
        for m, (v, n) in sorted(mensal.items())
    ]

    # Média por dia da semana, contando só os dias em que houve venda.
    semana = defaultdict(lambda: [ZERO, 0, 0])
    for d, v in receita_dia.items():
        semana[d.weekday()][0] += v
        semana[d.weekday()][1] += len(pedidos_dia[d])
        semana[d.weekday()][2] += 1
    dia_semana = [
        {"dia": DIAS_SEMANA[w], "dias_com_venda": c, "receita_media": _dinheiro(v / c), "pedidos_medio": round(n / c, 1)}
        for w, (v, n, c) in sorted(semana.items())
    ]

    produtos_cad = {p["id"]: p for p in Produto.objects.values("id", "nome", "preco", "disponivel", "categoria__nome")}
    def soma(prod_id, de, ate):
        q, v = 0, ZERO
        for d, (qq, vv) in por_produto_dia.get(prod_id, {}).items():
            if de <= d <= ate:
                q += qq
                v += vv
        return q, v

    produtos = []
    for pid, cad in produtos_cad.items():
        # Mesmas janelas fechadas dos períodos, para os números baterem entre si.
        q30, v30 = soma(pid, hoje - timedelta(days=30), ontem)
        q30a, _ = soma(pid, hoje - timedelta(days=60), hoje - timedelta(days=31))
        q7, _ = soma(pid, hoje - timedelta(days=7), ontem)
        qh, _ = soma(pid, hoje, hoje)
        qt, vt = soma(pid, inicio, hoje)
        dias = por_produto_dia.get(pid, {})
        produtos.append({
            "nome": cad["nome"],
            "categoria": cad["categoria__nome"],
            "preco_atual": str(cad["preco"]),
            "disponivel": cad["disponivel"],
            "qtd_hoje": qh,
            "qtd_7_dias": q7,
            "qtd_30_dias": q30,
            "receita_30_dias": _dinheiro(v30),
            "qtd_30_dias_anteriores": q30a,
            "variacao_qtd_pct": _variacao(Decimal(q30), Decimal(q30a)),
            "qtd_total": qt,
            "receita_total": _dinheiro(vt),
            "ultima_venda": str(max(dias)) if dias else None,
        })
    produtos.sort(key=lambda p: (-p["qtd_30_dias"], -p["qtd_total"], p["nome"]))

    receita_30 = sum((Decimal(p["receita_30_dias"]) for p in produtos), ZERO)
    cat = defaultdict(lambda: [ZERO, 0])
    for p in produtos:
        cat[p["categoria"] or "Sem categoria"][0] += Decimal(p["receita_30_dias"])
        cat[p["categoria"] or "Sem categoria"][1] += p["qtd_30_dias"]
    categorias = sorted(
        (
            {"nome": n, "receita_30_dias": _dinheiro(v), "itens_30_dias": q, "participacao_pct": float((v / receita_30 * 100).quantize(Decimal("0.1"))) if receita_30 else 0.0}
            for n, (v, q) in cat.items()
        ),
        key=lambda c: -Decimal(c["receita_30_dias"]),
    )

    mesas = sorted(
        (
            {"numero": m, "pedidos_30_dias": len(pedidos_mesa_30.get(m, ())), "receita_30_dias": _dinheiro(receita_mesa_30.get(m, ZERO))}
            for m in Mesa.objects.values_list("numero", flat=True)
        ),
        key=lambda m: m["numero"],
    )

    total_receita = sum(receita_dia.values(), ZERO)
    total_pedidos = sum(len(s) for s in pedidos_dia.values())
    primeiro = min(receita_dia) if receita_dia else None
    return {
        "hoje": str(hoje),
        "janela": {"de": str(inicio), "ate": str(hoje), "dias": DIAS_ANALISADOS},
        "primeira_venda": str(primeiro) if primeiro else None,
        "dias_com_venda": len(receita_dia),
        "total": {
            "receita": _dinheiro(total_receita),
            "pedidos_entregues": total_pedidos,
            "ticket_medio": _dinheiro(total_receita / total_pedidos) if total_pedidos else "0.00",
            "cancelados": sum(cancelados_por_dia.values()),
        },
        "periodos": periodos,
        "diario_30_dias": diario,
        "mensal": mensal_lista,
        "dia_semana": dia_semana,
        "horarios": [{"hora": h, "pedidos": n} for h, n in sorted(pedidos_por_hora.items())],
        "produtos": produtos,
        "categorias_30_dias": categorias,
        "mesas_30_dias": mesas,
        "tempo_medio_atendimento_min_30_dias": round(sum(duracoes_30) / len(duracoes_30), 1) if duracoes_30 else None,
    }
