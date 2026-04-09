"""
YOLO model loader. Centralizes model path and loading for GPU inference.
"""
from pathlib import Path
from typing import Any, Optional

from django.conf import settings


def load_yolo_model(weights_path: Optional[str] = None) -> Any:
    """
    Load Ultralytics YOLO model. Uses GPU if available.
    """
    path = weights_path or getattr(settings, "YOLO_MODEL_PATH", "best.pt")
    from ultralytics import YOLO
    model = YOLO(path)
    return model


def get_model_path() -> str:
    """Return configured model path for detector."""
    return getattr(settings, "YOLO_MODEL_PATH", "best.pt")


def get_model_registry() -> dict[str, str]:
    """Return available models (key -> weights path)."""
    return getattr(settings, "YOLO_MODEL_REGISTRY", {"default": get_model_path()})


def resolve_model_path(model_key: Optional[str]) -> str:
    """Resolve model key to weights path; fallback to default."""
    reg = get_model_registry()
    if not model_key:
        return reg.get("default") or get_model_path()
    return reg.get(model_key) or reg.get("default") or get_model_path()
