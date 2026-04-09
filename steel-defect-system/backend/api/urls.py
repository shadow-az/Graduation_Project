"""
API URL routing.
"""
from django.urls import path

from . import views

urlpatterns = [
    # 检测相关
    path("detect/", views.DetectView.as_view(), name="detect"),
    path("history/", views.HistoryView.as_view(), name="history"),
    path("statistics/", views.StatisticsView.as_view(), name="statistics"),
    path("models/", views.ModelListView.as_view(), name="models"),
    path("recordbook/", views.RecordBookView.as_view(), name="recordbook"),
    path("batches/", views.BatchView.as_view(), name="batches"),
    path("batches/<int:batch_id>/", views.BatchDetailView.as_view(), name="batches-detail"),
    path("batches/<int:batch_id>/stats/", views.BatchStatsView.as_view(), name="batches-stats"),
    path("batches/<int:batch_id>/images/", views.BatchImagesView.as_view(), name="batches-images"),
    # 认证相关
    path("auth/register/", views.RegisterView.as_view(), name="auth-register"),
    path("auth/login/", views.LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", views.RefreshTokenView.as_view(), name="auth-refresh"),
    path("auth/me/", views.MeView.as_view(), name="auth-me"),
    path("auth/users/", views.UserListView.as_view(), name="auth-users"),
]
