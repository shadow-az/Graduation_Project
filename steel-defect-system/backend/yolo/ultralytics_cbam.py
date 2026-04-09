"""
Compatibility shim for models that reference CBAM modules under Ultralytics paths.

Common custom weights may import CBAM via:
- `ultralytics.nn.modules.CBAM`
- `ultralytics.nn.modules.cbam`

This file registers a minimal implementation at runtime via `sys.modules`.
"""

from __future__ import annotations

import sys
from types import ModuleType


def _build_cbam_module() -> ModuleType:
    import torch
    import torch.nn as nn

    class ChannelAttention(nn.Module):
        def __init__(self, channels: int) -> None:
            super().__init__()
            self.pool = nn.AdaptiveAvgPool2d(1)
            self.fc = nn.Conv2d(channels, channels, 1, 1, 0, bias=True)
            self.act = nn.Sigmoid()

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return x * self.act(self.fc(self.pool(x)))

    class SpatialAttention(nn.Module):
        """Spatial-attention module."""

        def __init__(self, kernel_size: int = 7) -> None:
            super().__init__()
            assert kernel_size in (3, 7), "kernel size must be 3 or 7"
            padding = 3 if kernel_size == 7 else 1
            self.cv1 = nn.Conv2d(2, 1, kernel_size, padding=padding, bias=False)
            self.act = nn.Sigmoid()

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return x * self.act(
                self.cv1(
                    torch.cat(
                        [
                            torch.mean(x, 1, keepdim=True),
                            torch.max(x, 1, keepdim=True)[0],
                        ],
                        1,
                    )
                )
            )

    class CBAM(nn.Module):
        """Convolutional Block Attention Module."""

        def __init__(self, c1: int, kernel_size: int = 7, *args, **kwargs) -> None:
            super().__init__()
            self.channel_attention = ChannelAttention(c1)
            self.spatial_attention = SpatialAttention(kernel_size)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return self.spatial_attention(self.channel_attention(x))

    m = ModuleType("ultralytics.nn.modules.CBAM")
    m.ChannelAttention = ChannelAttention
    m.SpatialAttention = SpatialAttention
    m.CBAM = CBAM
    return m


def ensure_ultralytics_cbam() -> None:
    """Ensure common CBAM import paths work before loading weights."""

    mod = _build_cbam_module()
    for key in ("ultralytics.nn.modules.CBAM", "ultralytics.nn.modules.cbam"):
        if key not in sys.modules:
            sys.modules[key] = mod

