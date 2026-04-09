from django.contrib import admin
from .models import DetectionRecord, RecordBookItem, DetectionCounter, DetectionImage, DetectionBatch


@admin.register(DetectionBatch)
class DetectionBatchAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "created_by", "created_at")
    search_fields = ("name", "created_by__username")


@admin.register(DetectionImage)
class DetectionImageAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "batch", "defect_count", "model_key", "created_at")
    list_filter = ("model_key", "batch")
    search_fields = ("image_path", "user__username", "batch__name")


@admin.register(DetectionRecord)
class DetectionRecordAdmin(admin.ModelAdmin):
    list_display = ("id", "detection_image", "defect_type", "confidence", "result_image_path", "created_at")
    list_filter = ("defect_type",)
    search_fields = ("defect_type", "image_path")


@admin.register(RecordBookItem)
class RecordBookItemAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "image", "created_at")
    search_fields = ("user__username", "image__id")


@admin.register(DetectionCounter)
class DetectionCounterAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "total_detections", "updated_at")
    search_fields = ("user__username",)
