"""
URL configuration for steel defect detection backend.
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def root_view(request):
    """根路径 / 返回 API 说明，避免 404。"""
    return JsonResponse({
        "name": "热轧钢板表面缺陷检测系统 API",
        "version": "1.0",
        "endpoints": {
            "detect": "/api/detect/",
            "history": "/api/history/",
            "statistics": "/api/statistics/",
            "auth_register": "/api/auth/register/",
            "auth_login": "/api/auth/login/",
            "auth_refresh": "/api/auth/refresh/",
            "auth_me": "/api/auth/me/",
        },
    })


urlpatterns = [
    path("", root_view),
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
