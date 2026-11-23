"""Entrada da API na Vercel: a função Python serve o Django inteiro (WSGI).

Todas as rotas são reescritas para cá pelo vercel.json. WebSocket não existe
neste ambiente; o frontend já consulta a API periodicamente.
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "smartfood.settings")

from django.core.wsgi import get_wsgi_application  # noqa: E402

app = get_wsgi_application()
