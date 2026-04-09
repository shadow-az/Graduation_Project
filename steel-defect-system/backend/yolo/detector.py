"""
YOLO detector. Isolated from API; uses model_loader for path.
GPU inference ready via Ultralytics.
"""
from pathlib import Path
from typing import Any, List

from django.conf import settings

from .model_loader import resolve_model_path
from .ultralytics_ca import ensure_ultralytics_ca
from .ultralytics_cbam import ensure_ultralytics_cbam
from .ultralytics_simam import ensure_ultralytics_simam


class YOLOLoadError(Exception):
    """PyTorch/Ultralytics 加载失败（如 Windows DLL 错误）时抛出。"""


class YOLODetector:
    """Encapsulates YOLO inference. Single place for model usage."""

    _model_cache: dict[str, object] = {}

    def __init__(self, model_key: str | None = None, model_path: str | None = None) -> None:
        path = model_path or resolve_model_path(model_key)
        try:
            # 兼容某些自定义权重引用 `ultralytics.nn.modules.CA`
            ensure_ultralytics_ca()
            # 兼容某些自定义权重引用 `ultralytics.nn.modules.CBAM`
            ensure_ultralytics_cbam()
            # 兼容某些自定义权重引用 `ultralytics.nn.modules.SimAM`
            ensure_ultralytics_simam()
            from ultralytics import YOLO
            if path in YOLODetector._model_cache:
                self.model = YOLODetector._model_cache[path]
            else:
                self.model = YOLO(path)
                YOLODetector._model_cache[path] = self.model
        except OSError as e:
            raise YOLOLoadError(
                "PyTorch 运行库加载失败（常见于 Windows：缺少 VC++ 运行库或 DLL 异常）。"
                "请安装 Microsoft Visual C++ Redistributable 或重新安装 PyTorch。原始错误: " + str(e)
            ) from e
        except Exception as e:
            raise YOLOLoadError("YOLO 模型加载失败: " + str(e)) from e

    def detect(self, image_path: str) -> List[dict[str, Any]]:
        """
        Run detection on image. Returns list of {class, confidence, bbox}.
        """
        path = Path(image_path)
        if not path.is_absolute():
            base = Path(settings.BASE_DIR)
            if (base / image_path).exists():
                image_path = str(base / image_path)
            elif (Path(settings.MEDIA_ROOT) / path.name).exists():
                image_path = str(Path(settings.MEDIA_ROOT) / path.name)
        results = self.model(image_path)

        out: List[dict[str, Any]] = []
        for r in results:
            if r.boxes is None:
                continue
            for i in range(len(r.boxes)):
                cls_id = int(r.boxes.cls[i].item())
                conf = float(r.boxes.conf[i].item())
                xyxy = r.boxes.xyxy[i].tolist()
                bbox = [int(round(x)) for x in xyxy]
                name = r.names.get(cls_id, f"class_{cls_id}")
                out.append({"class": name, "confidence": conf, "bbox": bbox})
        return out
