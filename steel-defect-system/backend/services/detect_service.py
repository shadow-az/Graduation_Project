"""
Detection service layer. Async-safe, GPU inference ready.
No HTTP or Django request logic — pure business logic.
只保存置信度最高的 3 条结果，并保存带边框的结果图到检测历史。
"""
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional

import cv2
from django.conf import settings
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, F, Prefetch
from django.utils import timezone

from api.models import DetectionBatch, DetectionCounter, DetectionImage, DetectionRecord
from yolo.detector import YOLODetector

TOP_K = 3
LINE_THICKNESS = 1
FONT_SCALE = 0.45
FONT_THICKNESS = 1

CLASS_NAMES = [
    "crazing",
    "inclusion",
    "patches",
    "pitted_surface",
    "rolled-in_scale",
    "scratches",
]
CLASS_COLORS_BGR = [
    (255, 77, 79),
    (82, 196, 26),
    (24, 144, 255),
    (24, 255, 255),
    (255, 24, 255),
    (255, 165, 0),
]


def _class_to_index(class_name: str) -> int:
    try:
        return CLASS_NAMES.index(class_name)
    except (ValueError, AttributeError):
        return 0


def _color_for_index(class_index: int) -> tuple[int, int, int]:
    return CLASS_COLORS_BGR[class_index % len(CLASS_COLORS_BGR)]


def _save_upload_and_path(upload) -> tuple[str, str]:
    media_root = Path(settings.MEDIA_ROOT)
    media_root.mkdir(parents=True, exist_ok=True)
    path = media_root / upload.name
    with open(path, "wb") as f:
        for chunk in upload.chunks():
            f.write(chunk)
    stored = f"media/{upload.name}"
    return str(path), stored


def _draw_bboxes_and_save(image_path: str, top_detections: list[dict[str, Any]]) -> str:
    media_root = Path(settings.MEDIA_ROOT)
    results_dir = media_root / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    stem = Path(image_path).stem
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_name = f"{stem}_{ts}_result.jpg"
    out_path = results_dir / out_name
    stored = f"media/results/{out_name}"

    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"无法读取图片: {image_path}")
    h, w = img.shape[:2]

    for d in top_detections:
        bbox = d["bbox"]
        x1 = int(round(bbox[0]))
        y1 = int(round(bbox[1]))
        x2 = int(round(bbox[2]))
        y2 = int(round(bbox[3]))
        x1 = max(0, min(x1, w - 1))
        y1 = max(0, min(y1, h - 1))
        x2 = max(0, min(x2, w))
        y2 = max(0, min(y2, h))
        if x2 <= x1 or y2 <= y1:
            continue
        class_idx = _class_to_index(d["class"])
        color = _color_for_index(class_idx)
        cv2.rectangle(img, (x1, y1), (x2, y2), color, LINE_THICKNESS)
        label = f"{class_idx} {(d['confidence'] * 100):.1f}%"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, FONT_SCALE, FONT_THICKNESS)
        pad = 4
        lw = tw + pad * 2
        lh = th + pad
        if y1 < lh + 2:
            ly1 = max(0, min(h - lh, y2 + 2))
            text_y = ly1 + th
        else:
            ly1 = max(0, min(h - lh, y1 - lh - 2))
            text_y = ly1 + th
        ly2 = ly1 + lh
        lx1 = max(0, min(w - lw, x1))
        lx2 = lx1 + lw
        if ly2 > ly1 and lx2 > lx1:
            cv2.rectangle(img, (lx1, ly1), (lx2, ly2), color, -1)
            cv2.putText(
                img,
                label,
                (lx1 + 2, text_y),
                cv2.FONT_HERSHEY_SIMPLEX,
                FONT_SCALE,
                (255, 255, 255),
                FONT_THICKNESS,
                cv2.LINE_AA,
            )

    cv2.imwrite(str(out_path), img)
    return stored


def _serialize_defect(rec: DetectionRecord) -> dict[str, Any]:
    return {
        "id": rec.id,
        "detection_image_id": rec.detection_image_id,
        "image_path": rec.image_path,
        "original_image_path": rec.image_path,
        "result_image_path": rec.result_image_path,
        "defect_type": rec.defect_type,
        "confidence": rec.confidence,
        "bbox": rec.bbox,
        "created_at": rec.created_at.isoformat(),
    }


def _sorted_defects(img: DetectionImage) -> list[DetectionRecord]:
    return sorted(list(img.defects.all()), key=lambda x: (-float(x.confidence or 0), x.id))


def _serialize_history_image(img: DetectionImage) -> dict[str, Any]:
    defects = [_serialize_defect(defect) for defect in _sorted_defects(img)]
    return {
        "id": img.id,
        "image_id": img.id,
        "image_path": img.result_image_path or img.image_path,
        "original_image_path": img.image_path,
        "result_image_path": img.result_image_path,
        "batch_id": img.batch_id,
        "batch_name": getattr(img.batch, "name", None) if img.batch_id else None,
        "batch_created_by": getattr(getattr(img.batch, "created_by", None), "username", None) if img.batch_id else None,
        "user_id": img.user_id,
        "username": getattr(img.user, "username", None) if img.user_id else None,
        "model_key": img.model_key,
        "inference_time_ms": img.inference_time_ms,
        "defect_count": img.defect_count,
        "created_at": img.created_at.isoformat(),
        "defects": defects,
        "primary_defect_type": defects[0]["defect_type"] if defects else "未检出",
        "primary_confidence": defects[0]["confidence"] if defects else None,
        "primary_bbox": defects[0]["bbox"] if defects else None,
    }


def detect_image_service(image, user=None, model_key: Optional[str] = None, batch_id: Optional[int] = None) -> dict[str, Any]:
    detector = YOLODetector(model_key=model_key)
    abs_path, stored_path = _save_upload_and_path(image)

    t0 = time.perf_counter()
    results = detector.detect(abs_path)
    inference_time_ms = (time.perf_counter() - t0) * 1000

    top_results = sorted(results, key=lambda x: x["confidence"], reverse=True)[:TOP_K]
    result_image_path: Optional[str] = None
    if top_results:
        result_image_path = _draw_bboxes_and_save(abs_path, top_results)

    batch = None
    if batch_id is not None:
        batch_qs = DetectionBatch.objects.filter(id=batch_id)
        if user is not None and not getattr(user, "is_staff", False):
            batch_qs = batch_qs.filter(created_by=user)
        batch = batch_qs.first()

    with transaction.atomic():
        img_row = DetectionImage.objects.create(
            user=user,
            batch=batch,
            image_path=stored_path,
            result_image_path=result_image_path,
            model_key=model_key or "default",
            inference_time_ms=round(inference_time_ms, 2),
            defect_count=len(top_results),
        )

        for r in top_results:
            DetectionRecord.objects.create(
                user=user,
                batch=batch,
                detection_image=img_row,
                image_path=stored_path,
                result_image_path=result_image_path,
                defect_type=r["class"],
                confidence=r["confidence"],
                bbox=r["bbox"],
            )

        inc = len(top_results)
        DetectionCounter.objects.get_or_create(user=None, defaults={"total_detections": 0})
        DetectionCounter.objects.filter(user=None).update(total_detections=F("total_detections") + inc)
        if user is not None:
            DetectionCounter.objects.get_or_create(user=user, defaults={"total_detections": 0})
            DetectionCounter.objects.filter(user=user).update(total_detections=F("total_detections") + inc)

    detections = [{"class": r["class"], "confidence": round(r["confidence"], 2), "bbox": r["bbox"]} for r in top_results]
    out: dict[str, Any] = {
        "detections": detections,
        "inference_time_ms": round(inference_time_ms, 2),
        "model_key": model_key or "default",
        "batch_id": batch_id,
        "image_id": img_row.id,
    }
    if result_image_path:
        out["result_image_path"] = result_image_path
    return out


def get_history(
    defect_type: Optional[str] = None,
    batch_id: Optional[int] = None,
    page: int = 1,
    page_size: int = 10,
    user=None,
    user_id: Optional[int] = None,
    username: Optional[str] = None,
) -> dict[str, Any]:
    auto_deleted = auto_delete_old_history(user=user)
    defect_qs = DetectionRecord.objects.order_by("-confidence", "id")
    if defect_type:
        defect_qs = defect_qs.filter(defect_type=defect_type)
    qs = (
        DetectionImage.objects.select_related("user", "batch", "batch__created_by")
        .prefetch_related(Prefetch("defects", queryset=defect_qs))
        .all()
        .order_by("-created_at")
    )
    is_admin = user is not None and getattr(user, "is_staff", False)
    if user is not None and not is_admin:
        qs = qs.filter(user=user)
    else:
        if user_id:
            qs = qs.filter(user_id=user_id)
        if username:
            qs = qs.filter(user__username__icontains=username)
    if batch_id:
        qs = qs.filter(batch_id=batch_id)
    if defect_type:
        qs = qs.filter(defects__defect_type=defect_type).distinct()
    paginator = Paginator(qs, page_size)
    p = paginator.get_page(page)
    return {
        "count": paginator.count,
        "page": page,
        "page_size": page_size,
        "auto_deleted": auto_deleted,
        "results": [_serialize_history_image(img) for img in p.object_list],
    }


def auto_delete_old_history(user=None, days: int = 7) -> int:
    cutoff = timezone.now() - timedelta(days=days)
    qs = DetectionImage.objects.filter(created_at__lt=cutoff).exclude(record_book_items__isnull=False)
    if user is not None and not getattr(user, "is_staff", False):
        qs = qs.filter(user=user)
    deleted, _ = qs.delete()
    return int(deleted)


def delete_history_record(record_id: int, user) -> None:
    qs = DetectionImage.objects.filter(id=record_id)
    if not getattr(user, "is_staff", False):
        qs = qs.filter(user=user)
    rec = qs.first()
    if rec is None:
        raise PermissionError("无权限或记录不存在。")
    rec.delete()


def get_statistics(user=None) -> dict[str, Any]:
    scoped_qs = DetectionRecord.objects.all()
    is_admin = user is not None and getattr(user, "is_staff", False)
    if user is not None and not is_admin:
        scoped_qs = scoped_qs.filter(user=user)

    if user is not None and not is_admin:
        counter = DetectionCounter.objects.filter(user=user).first()
    else:
        counter = DetectionCounter.objects.filter(user=None).first()
    total = int(getattr(counter, "total_detections", 0) or 0)
    if total == 0:
        existing = scoped_qs.count()
        if existing > 0:
            if user is not None and not is_admin:
                counter, _ = DetectionCounter.objects.get_or_create(user=user, defaults={"total_detections": existing})
                if int(counter.total_detections or 0) == 0:
                    DetectionCounter.objects.filter(user=user).update(total_detections=existing)
            else:
                counter, _ = DetectionCounter.objects.get_or_create(user=None, defaults={"total_detections": existing})
                if int(counter.total_detections or 0) == 0:
                    DetectionCounter.objects.filter(user=None).update(total_detections=existing)
            total = existing

    cutoff = timezone.now() - timedelta(days=7)
    last7_qs = scoped_qs.filter(created_at__gte=cutoff)
    by_type = scoped_qs.values("defect_type").annotate(count=Count("id")).order_by("-count")
    by_type_7d = last7_qs.values("defect_type").annotate(count=Count("id")).order_by("-count")
    return {
        "total_detections": total,
        "last7d_detections": last7_qs.count(),
        "by_defect_type": list(by_type),
        "by_defect_type_7d": list(by_type_7d),
    }
