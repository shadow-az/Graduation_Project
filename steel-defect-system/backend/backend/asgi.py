"""
ASGI config for steel defect detection backend.
Future WebSocket support can be mounted here.
"""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "backend.settings")

application = get_asgi_application()
