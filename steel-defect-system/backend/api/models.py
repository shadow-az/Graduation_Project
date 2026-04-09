"""
Django ORM models for detection records.
MySQL-backed, production-ready.
"""
from django.conf import settings
from django.db import models


class DetectionBatch(models.Model):
    """检测批次：用于批量上传、质量分析与追溯。"""

    name = models.CharField(max_length=128)
    note = models.CharField(max_length=512, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="detection_batches",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "detection_batch"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["created_at"]),
            models.Index(fields=["name"]),
        ]

    def __str__(self) -> str:
        return self.name


class DetectionImage(models.Model):
    """每张上传图片一次检测的汇总（用于历史/良率/追溯）。"""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="detection_images",
    )
    batch = models.ForeignKey(
        DetectionBatch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="images",
    )
    image_path = models.CharField(max_length=512)
    result_image_path = models.CharField(max_length=512, blank=True, null=True)
    model_key = models.CharField(max_length=64, default="default")
    inference_time_ms = models.FloatField(null=True, blank=True)
    defect_count = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "detection_image"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["created_at"]),
            models.Index(fields=["batch", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.id} ({self.defect_count})"


class DetectionRecord(models.Model):
    """Single detection record for hot-rolled steel surface defect."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="detection_records",
        help_text="发起该次检测的用户；为空表示匿名或历史数据。",
    )
    batch = models.ForeignKey(
        DetectionBatch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="records",
        help_text="所属批次；为空表示未归档到批次。",
    )
    detection_image = models.ForeignKey(
        DetectionImage,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="defects",
        help_text="所属检测图片汇总。",
    )
    image_path = models.CharField(max_length=512)
    result_image_path = models.CharField(max_length=512, blank=True, null=True)  # 带边框的结果图
    defect_type = models.CharField(max_length=64)
    confidence = models.FloatField()
    bbox = models.JSONField(default=list)  # [x1, y1, x2, y2]
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "detection_record"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["defect_type"]),
            models.Index(fields=["created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.defect_type} @ {self.created_at}"


class RecordBookItem(models.Model):
    """用户记录册（关注/收藏）的检测图片条目。"""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="record_book_items",
    )
    image = models.ForeignKey(
        DetectionImage,
        on_delete=models.CASCADE,
        related_name="record_book_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "record_book_item"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "image"], name="uniq_recordbook_user_image"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.image_id}"


class DetectionCounter(models.Model):
    """累计检测计数（用于“总检测次数”不随删除变化）。"""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="detection_counter",
        help_text="为空表示全局累计；不为空表示该用户累计。",
    )
    total_detections = models.BigIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "detection_counter"
        constraints = [
            models.UniqueConstraint(fields=["user"], name="uniq_detection_counter_user"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id or 'global'}: {self.total_detections}"
