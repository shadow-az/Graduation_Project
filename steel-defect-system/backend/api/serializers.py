"""
REST serializers. No business logic, data only.
"""
from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import DetectionBatch, DetectionImage, DetectionRecord, RecordBookItem

User = get_user_model()


class DetectionItemSerializer(serializers.Serializer):
    """Single detection item in API response."""

    class_name = serializers.CharField(source="class")
    confidence = serializers.FloatField()
    bbox = serializers.ListField(child=serializers.IntegerField())


class DetectResponseSerializer(serializers.Serializer):
    """Response for POST /api/detect/."""

    detections = DetectionItemSerializer(many=True)


class DetectionRecordSerializer(serializers.ModelSerializer):
    """Serializer for DetectionRecord model."""

    original_image_path = serializers.CharField(source="image_path", read_only=True)

    class Meta:
        model = DetectionRecord
        fields = [
            "id",
            "detection_image_id",
            "image_path",
            "original_image_path",
            "result_image_path",
            "defect_type",
            "confidence",
            "bbox",
            "created_at",
        ]
        read_only_fields = fields


class DetectionBatchSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)
    created_by_id = serializers.IntegerField(source="created_by.id", read_only=True, allow_null=True)

    class Meta:
        model = DetectionBatch
        fields = ["id", "name", "note", "created_at", "created_by_id", "created_by_username"]
        read_only_fields = fields


class DetectionBatchCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=128)
    note = serializers.CharField(max_length=512, required=False, allow_blank=True)


class DetectionImageSerializer(serializers.ModelSerializer):
    image_id = serializers.IntegerField(source="id", read_only=True)
    batch = DetectionBatchSerializer(read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)
    username = serializers.CharField(source="user.username", read_only=True, allow_null=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True, allow_null=True)
    defects = serializers.SerializerMethodField()
    primary_defect_type = serializers.SerializerMethodField()
    primary_confidence = serializers.SerializerMethodField()
    primary_bbox = serializers.SerializerMethodField()

    class Meta:
        model = DetectionImage
        fields = [
            "id",
            "image_id",
            "image_path",
            "result_image_path",
            "model_key",
            "inference_time_ms",
            "defect_count",
            "batch",
            "batch_name",
            "user_id",
            "username",
            "defects",
            "primary_defect_type",
            "primary_confidence",
            "primary_bbox",
            "created_at",
        ]
        read_only_fields = fields

    def _ordered_defects(self, obj: DetectionImage):
        defects = list(obj.defects.all())
        return sorted(defects, key=lambda x: (-float(x.confidence or 0), x.id))

    def get_defects(self, obj: DetectionImage):
        return DetectionRecordSerializer(self._ordered_defects(obj), many=True).data

    def get_primary_defect_type(self, obj: DetectionImage):
        defects = self._ordered_defects(obj)
        return defects[0].defect_type if defects else None

    def get_primary_confidence(self, obj: DetectionImage):
        defects = self._ordered_defects(obj)
        return defects[0].confidence if defects else None

    def get_primary_bbox(self, obj: DetectionImage):
        defects = self._ordered_defects(obj)
        return defects[0].bbox if defects else None


class RecordBookItemSerializer(serializers.ModelSerializer):
    image = DetectionImageSerializer(read_only=True)

    class Meta:
        model = RecordBookItem
        fields = ["id", "image", "created_at"]
        read_only_fields = fields


class RecordBookCreateSerializer(serializers.Serializer):
    image_id = serializers.IntegerField(required=False)
    record_id = serializers.IntegerField(required=False)

    def validate(self, attrs):
        image_id = attrs.get("image_id")
        record_id = attrs.get("record_id")
        if not image_id and not record_id:
            raise serializers.ValidationError("必须提供 image_id 或 record_id。")
        if image_id and not DetectionImage.objects.filter(id=image_id).exists():
            raise serializers.ValidationError({"image_id": "检测图片不存在。"})
        if record_id and not DetectionRecord.objects.filter(id=record_id).exists():
            raise serializers.ValidationError({"record_id": "检测记录不存在。"})
        return attrs


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "is_staff", "date_joined"]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_username(self, value: str) -> str:
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("该用户名已被占用。")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            password=validated_data["password"],
        )
        return user


class LoginSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["is_staff"] = user.is_staff
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
