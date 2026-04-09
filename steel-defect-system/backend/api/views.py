"""
API views. No business logic — delegate to service layer.
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import DetectionBatch, DetectionImage, DetectionRecord, RecordBookItem
from .serializers import (
    DetectionBatchCreateSerializer,
    DetectionBatchSerializer,
    DetectionImageSerializer,
    LoginSerializer,
    RecordBookCreateSerializer,
    RecordBookItemSerializer,
    RegisterSerializer,
    UserSerializer,
)
from services.detect_service import delete_history_record, detect_image_service, get_history, get_statistics
from yolo.detector import YOLOLoadError
from yolo.model_loader import get_model_registry

User = get_user_model()


class DetectView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request: Request) -> Response:
        image = request.FILES.get("image")
        model_key = request.data.get("model_key") or request.query_params.get("model_key") or None
        batch_id = request.data.get("batch_id") or request.query_params.get("batch_id") or None
        if not image:
            return Response({"error": "Missing 'image' file."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            result = detect_image_service(
                image,
                user=request.user,
                model_key=model_key,
                batch_id=int(batch_id) if batch_id else None,
            )
            return Response(result, status=status.HTTP_200_OK)
        except YOLOLoadError as e:
            return Response({"error": "AI 推理环境不可用", "detail": str(e)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except OSError as e:
            return Response({"error": "AI 推理环境不可用", "detail": str(e)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)


class HistoryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        defect_type = request.query_params.get("defect_type")
        batch_id = request.query_params.get("batch_id")
        user_id = request.query_params.get("user_id")
        username = request.query_params.get("username")
        page = int(request.query_params.get("page", 1))
        page_size = min(int(request.query_params.get("page_size", 10)), 100)
        data = get_history(
            defect_type=defect_type,
            batch_id=int(batch_id) if batch_id else None,
            page=page,
            page_size=page_size,
            user=request.user,
            user_id=int(user_id) if user_id else None,
            username=username or None,
        )
        return Response(data, status=status.HTTP_200_OK)

    def delete(self, request: Request) -> Response:
        ids = request.data.get("ids")
        if isinstance(ids, list):
            deleted = 0
            try:
                for record_id in ids:
                    delete_history_record(int(record_id), user=request.user)
                    deleted += 1
                return Response({"deleted": deleted}, status=status.HTTP_200_OK)
            except PermissionError as e:
                return Response({"error": str(e), "deleted": deleted}, status=status.HTTP_403_FORBIDDEN)
            except (ValueError, TypeError):
                return Response({"error": "Invalid 'ids'."}, status=status.HTTP_400_BAD_REQUEST)

        record_id = request.query_params.get("id") or request.data.get("id")
        if not record_id:
            return Response({"error": "Missing 'id' or 'ids'."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            delete_history_record(int(record_id), user=request.user)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except PermissionError as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError:
            return Response({"error": "Invalid 'id'."}, status=status.HTTP_400_BAD_REQUEST)


class StatisticsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_statistics(user=request.user), status=status.HTTP_200_OK)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LoginView(TokenObtainPairView):
    permission_classes = [permissions.AllowAny]
    serializer_class = LoginSerializer


class RefreshTokenView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class UserListView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request: Request) -> Response:
        users = User.objects.all().order_by("id")
        return Response(UserSerializer(users, many=True).data, status=status.HTTP_200_OK)


class ModelListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        reg = get_model_registry()
        return Response({"models": [{"key": k, "path": v} for k, v in reg.items()]}, status=status.HTTP_200_OK)


class RecordBookView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        defect_type = request.query_params.get("defect_type")
        items = (
            RecordBookItem.objects.filter(user=request.user)
            .select_related("image", "image__user", "image__batch", "image__batch__created_by")
            .prefetch_related("image__defects")
            .order_by("-created_at")
        )
        if defect_type:
            items = items.filter(image__defects__defect_type=defect_type).distinct()
        return Response({"results": RecordBookItemSerializer(items, many=True).data}, status=status.HTTP_200_OK)

    def post(self, request: Request) -> Response:
        serializer = RecordBookCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        image_id = serializer.validated_data.get("image_id")
        record_id = serializer.validated_data.get("record_id")
        if image_id:
            qs = DetectionImage.objects.filter(id=image_id)
        else:
            qs = DetectionImage.objects.filter(defects__id=record_id)
        if not getattr(request.user, "is_staff", False):
            qs = qs.filter(user=request.user)
        img = qs.distinct().first()
        if img is None:
            return Response({"error": "无权限或记录不存在。"}, status=status.HTTP_403_FORBIDDEN)
        obj, _created = RecordBookItem.objects.get_or_create(user=request.user, image=img)
        return Response(RecordBookItemSerializer(obj).data, status=status.HTTP_201_CREATED)

    def delete(self, request: Request) -> Response:
        item_id = request.query_params.get("id") or request.data.get("id")
        image_id = request.query_params.get("image_id") or request.data.get("image_id")
        qs = RecordBookItem.objects.filter(user=request.user)
        if item_id:
            qs = qs.filter(id=item_id)
        elif image_id:
            qs = qs.filter(image_id=image_id)
        else:
            return Response({"error": "Missing 'id' or 'image_id'."}, status=status.HTTP_400_BAD_REQUEST)
        deleted, _ = qs.delete()
        if deleted == 0:
            return Response({"error": "记录册条目不存在。"}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class BatchView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request) -> Response:
        qs = DetectionBatch.objects.select_related("created_by").all().order_by("-created_at")
        if not getattr(request.user, "is_staff", False):
            qs = qs.filter(created_by=request.user)
        return Response({"results": DetectionBatchSerializer(qs, many=True).data}, status=status.HTTP_200_OK)

    def post(self, request: Request) -> Response:
        serializer = DetectionBatchCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        name = serializer.validated_data["name"].strip()
        if DetectionBatch.objects.filter(created_by=request.user, name=name).exists():
            return Response({"error": "你已创建过同名批次，请使用其他批次名称。"}, status=status.HTTP_400_BAD_REQUEST)
        obj = DetectionBatch.objects.create(
            name=name,
            note=serializer.validated_data.get("note", ""),
            created_by=request.user,
        )
        return Response(DetectionBatchSerializer(obj).data, status=status.HTTP_201_CREATED)


class BatchDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request: Request, batch_id: int) -> Response:
        b_qs = DetectionBatch.objects.filter(id=batch_id)
        if not getattr(request.user, "is_staff", False):
            b_qs = b_qs.filter(created_by=request.user)
        b = b_qs.first()
        if b is None:
            return Response({"error": "批次不存在。"}, status=status.HTTP_404_NOT_FOUND)
        if DetectionImage.objects.filter(batch_id=batch_id).exists():
            return Response({"error": "该批次已有检测图片，禁止删除。"}, status=status.HTTP_400_BAD_REQUEST)
        b.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BatchStatsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request, batch_id: int) -> Response:
        qs = DetectionImage.objects.filter(batch_id=batch_id)
        if not getattr(request.user, "is_staff", False):
            qs = qs.filter(batch__created_by=request.user)
        if not qs.exists():
            return Response({"error": "批次不存在或暂无数据。"}, status=status.HTTP_404_NOT_FOUND)

        total_images = qs.count()
        defect_images = qs.filter(defect_count__gt=0).count()
        ok_images = total_images - defect_images
        yield_rate = (ok_images / total_images) if total_images else 0.0

        last7_cutoff = timezone.now() - timedelta(days=7)
        last7_total = qs.filter(created_at__gte=last7_cutoff).count()
        last7_defect = qs.filter(created_at__gte=last7_cutoff, defect_count__gt=0).count()

        record_qs = DetectionRecord.objects.filter(batch_id=batch_id)
        if not getattr(request.user, "is_staff", False):
            record_qs = record_qs.filter(batch__created_by=request.user)
        by_defect_type = record_qs.values("defect_type").annotate(count=Count("id")).order_by("-count")

        return Response(
            {
                "batch_id": batch_id,
                "total_images": total_images,
                "defect_images": defect_images,
                "ok_images": ok_images,
                "yield_rate": round(yield_rate, 4),
                "last7_total_images": last7_total,
                "last7_defect_images": last7_defect,
                "by_defect_type": list(by_defect_type),
            },
            status=status.HTTP_200_OK,
        )


class BatchImagesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request: Request, batch_id: int) -> Response:
        only_defect = request.query_params.get("only_defect")
        qs = (
            DetectionImage.objects.filter(batch_id=batch_id)
            .select_related("user", "batch")
            .prefetch_related("defects")
            .order_by("-created_at")
        )
        if not getattr(request.user, "is_staff", False):
            qs = qs.filter(batch__created_by=request.user)
        if only_defect in ("1", "true", "True"):
            qs = qs.filter(defect_count__gt=0)
        return Response({"results": DetectionImageSerializer(qs, many=True).data}, status=status.HTTP_200_OK)
