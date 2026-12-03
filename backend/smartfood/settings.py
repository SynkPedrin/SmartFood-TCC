from pathlib import Path
from decouple import config
import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent

# Na Vercel a API roda como função serverless: disco só gravável em /tmp, sem
# processo contínuo (sem WebSocket) e sem collectstatic no build.
NA_VERCEL = bool(config("VERCEL", default=""))

SECRET_KEY = config("SECRET_KEY")
DEBUG = config("DEBUG", default=False, cast=bool)
ALLOWED_HOSTS = config("ALLOWED_HOSTS", default="localhost").split(",")

DJANGO_APPS = [
    # antes do admin de proposito: e o daphne que passa a servir o runserver,
    # senao o runserver sobe em WSGI e o WebSocket nao existe
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework.authtoken",
    "corsheaders",
    "drf_spectacular",
    "django_filters",
    "channels",
]

LOCAL_APPS = [
    "apps.categorias",
    "apps.produtos",
    "apps.mesas",
    "apps.pedidos",
    "apps.restaurante",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "smartfood.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "smartfood.wsgi.application"
ASGI_APPLICATION = "smartfood.asgi.application"

_database_url = config("DATABASE_URL", default="")
_url_is_valid = _database_url and "[" not in _database_url and "SUA-SENHA" not in _database_url

if _url_is_valid:
    _is_sqlite = _database_url.startswith("sqlite")
    DATABASES = {"default": dj_database_url.parse(
        _database_url,
        conn_max_age=config("DB_CONN_MAX_AGE", default=60 if NA_VERCEL else 600, cast=int),
        conn_health_checks=True,  # função que acorda pode herdar conexão já fechada pelo banco
        ssl_require=config("DB_SSL_REQUIRE", default=not _is_sqlite, cast=bool),
    )}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": config("DB_NAME", default="smartfood"),
            "USER": config("DB_USER", default="smartfood"),
            "PASSWORD": config("DB_PASSWORD", default=""),
            "HOST": config("DB_HOST", default="db"),
            "PORT": config("DB_PORT", default="5432"),
        }
    }

# Com Redis, o aviso da cozinha funciona entre vários processos. Sem Redis
# (máquina de desenvolvimento sem Docker), cai para a camada em memória, que
# vale só dentro do processo: suficiente para desenvolver e apresentar.
#
# A escolha é por alcance real, não pela variável existir: no docker-compose a
# REDIS_URL aponta para o host "redis", que fora do Docker não resolve, e o
# WebSocket morria tentando conectar.
_redis_url = config("REDIS_URL", default="")


def _alcancavel(url: str) -> bool:
    import socket
    from urllib.parse import urlparse

    host = urlparse(url).hostname
    if not host:
        return False
    try:
        socket.gethostbyname(host)
        return True
    except OSError:
        return False


if _redis_url and _alcancavel(_redis_url):
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [_redis_url]},
        }
    }
else:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = Path("/tmp/media") if NA_VERCEL else BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Senha do usuário de demonstração criado por `manage.py seed_demo`.
DEMO_PASSWORD = config("DEMO_PASSWORD", default="")

REST_FRAMEWORK = {
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle", "rest_framework.throttling.UserRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": "120/min", "user": "600/min", "login": "10/min", "ia_anon": "20/min", "ia_user": "60/min", "pulso": "900/min"},
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "smartfood.excecoes.tratar_excecao",
    # Token para a equipe (totem e cardápio continuam de leitura pública).
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "smartfood.authentication.ExpiringTokenAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "smartfood.permissions.LeituraPublicaEscritaAutenticada",
    ],
    "DEFAULT_PAGINATION_CLASS": "smartfood.pagination.PaginacaoPadrao",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
}

SPECTACULAR_SETTINGS = {
    "TITLE": "SmartFood API",
    "DESCRIPTION": "API do sistema de gestão de pedidos SmartFood - TCC UniSalesiano 2026",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

# Origens do frontend. Vem de CORS_ORIGINS quando definida, separada por vírgula,
# porque a porta 3000 nem sempre está livre na máquina de quem desenvolve.
CORS_ALLOWED_ORIGINS = [
    origem.strip()
    for origem in config(
        "CORS_ORIGINS",
        default="http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001,http://localhost:8080,http://127.0.0.1:8080",
    ).split(",")
    if origem.strip()
]

# Permite que o site público (Vercel, HTTPS) fale com o backend local (127.0.0.1)
# durante a fase de testes: o Chrome exige este header no preflight de Private
# Network Access. Sem efeito quando a origem não é rede privada.
CORS_ALLOW_PRIVATE_NETWORK = True

# Uma instalação atende um restaurante. A seleção de conta não é autorização.
RESTAURANTE_CONTA = config("CEREBRO_CONTA_PADRAO", default="smartfood-demo")
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
SECURE_CONTENT_TYPE_NOSNIFF = True
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_SSL_REDIRECT = config("SECURE_SSL_REDIRECT", default=not DEBUG, cast=bool)
SECURE_HSTS_SECONDS = config("SECURE_HSTS_SECONDS", default=0 if DEBUG else 31536000, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_HSTS_PRELOAD = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
CSRF_TRUSTED_ORIGINS = [x.strip() for x in config("CSRF_TRUSTED_ORIGINS", default="").split(",") if x.strip()]
CORS_ALLOW_PRIVATE_NETWORK = DEBUG
CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": _redis_url}} if _redis_url and _alcancavel(_redis_url) else {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
LOGGING = {"version": 1, "disable_existing_loggers": False, "handlers": {"console": {"class": "logging.StreamHandler"}}, "root": {"handlers": ["console"], "level": "INFO"}}

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    # Sem collectstatic na Vercel não há manifesto; o armazenamento simples serve.
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage" if NA_VERCEL else "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

TOKEN_TTL_HOURS = config("TOKEN_TTL_HOURS", default=24, cast=int)
