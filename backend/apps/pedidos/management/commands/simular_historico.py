"""Gera um histórico de vendas de demonstração (dias anteriores a hoje).

    python manage.py simular_historico              # 90 dias para trás
    python manage.py simular_historico --dias 120
    python manage.py simular_historico --remover    # apaga só o que este comando criou

Serve para a IA de gestão e os relatórios terem o que analisar numa instalação
nova. Os pedidos são todos de dias passados e já finalizados (entregues ou
cancelados), com o preço do cardápio atual congelado no item, então não tocam a
fila da cozinha nem o status das mesas. O sorteio é determinístico: rodar de novo
gera exatamente o mesmo histórico.

Cada pedido leva uma chave de idempotência derivada do dia, num espaço próprio
(diferente do turno simulado), para o comando reconhecer o que é seu e nunca
apagar pedido real.
"""

import random
import uuid
from datetime import datetime, time, timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.mesas.models import Mesa
from apps.pedidos.models import ItemPedido, Pedido
from apps.produtos.models import Produto

NAMESPACE = uuid.UUID("0f6a2b8e-3c41-4f7d-9e15-a2c4b6d8e901")
MAX_POR_DIA = 80

# Pedidos médios por dia da semana (segunda = 0): fim de semana enche.
MOVIMENTO = [13, 14, 16, 18, 25, 31, 27]

# Peso de cada categoria no prato principal do pedido.
PESO_CATEGORIA = {"Burgers": 3.2, "Combos": 2.6, "Entradas": 1.4, "Infantil": 0.9}


class Command(BaseCommand):
    help = "Gera um histórico de vendas de demonstração para os dias anteriores a hoje."

    def add_arguments(self, parser):
        parser.add_argument("--dias", type=int, default=90, help="Quantos dias para trás (padrão 90).")
        parser.add_argument("--remover", action="store_true", help="Apaga o histórico simulado e sai.")

    def handle(self, *args, **opts):
        hoje = timezone.localdate()
        if opts["remover"]:
            with transaction.atomic():
                n = self._apagar(hoje, 400)
            self.stdout.write(f"{n} pedidos do histórico simulado removidos.")
            return

        dias = opts["dias"]
        if not 1 <= dias <= 365:
            raise CommandError("Use --dias entre 1 e 365.")
        mesas = list(Mesa.objects.order_by("numero"))
        produtos = list(
            Produto.objects.select_related("categoria").filter(disponivel=True, categoria__ativo=True).order_by("id")
        )
        if not mesas or not produtos:
            raise CommandError("Cadastre mesas e cardápio antes (seed_menu).")

        principais = [p for p in produtos if p.categoria.nome in PESO_CATEGORIA]
        bebidas = [p for p in produtos if p.categoria.nome == "Bebidas"]
        sobremesas = [p for p in produtos if p.categoria.nome == "Sobremesas"]
        if not principais:
            principais = produtos

        rng = random.Random(2026)
        # Popularidade própria de cada item e uma tendência leve (alguns sobem, outros caem),
        # para o histórico ter ranking e movimento, como um restaurante de verdade.
        fama = {p.id: rng.uniform(0.45, 1.7) for p in produtos}
        tendencia = {p.id: rng.uniform(-0.5, 0.6) for p in produtos}
        tz = timezone.get_current_timezone()

        criados = 0
        with transaction.atomic():
            self._apagar(hoje, dias)
            for atras in range(dias, 0, -1):
                dia = hoje - timedelta(days=atras)
                progresso = 1 - atras / dias  # 0 no início do histórico, ~1 ontem
                drng = random.Random(f"{dia}")
                quantos = max(4, round(MOVIMENTO[dia.weekday()] * (0.88 + 0.12 * progresso) * drng.uniform(0.8, 1.2)))
                quantos = min(quantos, MAX_POR_DIA)
                novos, linhas = [], []
                for n in range(quantos):
                    almoco = drng.random() < 0.58
                    inicio = time(11, 30) if almoco else time(18, 30)
                    janela = 180 if almoco else 210
                    criado = timezone.make_aware(datetime.combine(dia, inicio), tz) + timedelta(minutes=drng.uniform(0, janela))
                    cancelado = drng.random() < 0.035
                    pedido = Pedido(
                        mesa=drng.choice(mesas),
                        status=Pedido.Status.CANCELADO if cancelado else Pedido.Status.ENTREGUE,
                        chave_idempotencia=uuid.uuid5(NAMESPACE, f"{dia}:{n}"),
                    )
                    pedido._criado = criado
                    pedido._fim = criado + timedelta(minutes=drng.uniform(6, 14) if cancelado else drng.uniform(17, 46))
                    novos.append(pedido)

                    def peso(p):
                        return PESO_CATEGORIA.get(p.categoria.nome, 1) * fama[p.id] * max(0.15, 1 + tendencia[p.id] * (progresso - 0.5))

                    escolhidos = {}
                    pessoas = drng.choice([1, 2, 2, 2, 3, 4])
                    for _ in range(drng.randint(1, min(3, pessoas + 1))):
                        p = drng.choices(principais, weights=[peso(x) for x in principais])[0]
                        escolhidos[p] = escolhidos.get(p, 0) + drng.choice([1, 1, 1, 2])
                    if bebidas and drng.random() < 0.82:
                        b = drng.choices(bebidas, weights=[fama[x.id] for x in bebidas])[0]
                        escolhidos[b] = escolhidos.get(b, 0) + max(1, min(pessoas, 4))
                    if sobremesas and drng.random() < 0.28:
                        s = drng.choices(sobremesas, weights=[fama[x.id] for x in sobremesas])[0]
                        escolhidos[s] = escolhidos.get(s, 0) + 1
                    linhas.append([(p, min(q, 6)) for p, q in escolhidos.items()])

                Pedido.objects.bulk_create(novos)
                # auto_now_add/auto_now ignoram o valor na criação; o horário real entra depois.
                for p in novos:
                    p.criado_em, p.atualizado_em = p._criado, p._fim
                Pedido.objects.bulk_update(novos, ["criado_em", "atualizado_em"])
                ItemPedido.objects.bulk_create(
                    ItemPedido(pedido=pedido, produto=p, quantidade=q, preco_unitario=p.preco)
                    for pedido, itens in zip(novos, linhas)
                    for p, q in itens
                )
                criados += len(novos)

        self.stdout.write(self.style.SUCCESS(f"Histórico simulado: {criados} pedidos em {dias} dias (até ontem)."))

    def _apagar(self, hoje, dias):
        """Apaga os pedidos simulados dos últimos `dias` dias, em lotes (limite de parâmetros do SQLite)."""
        total = 0
        for d in range(1, dias + 1):
            chaves = [uuid.uuid5(NAMESPACE, f"{hoje - timedelta(days=d)}:{n}") for n in range(MAX_POR_DIA)]
            total += Pedido.objects.filter(chave_idempotencia__in=chaves).delete()[1].get("pedidos.Pedido", 0)
        return total
