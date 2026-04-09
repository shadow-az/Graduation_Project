"""
Compatibility shim for models that reference `ultralytics.nn.modules.CA`.

Some custom-trained YOLO weights embed a layer named `CA` (Coordinate Attention)
under the import path `ultralytics.nn.modules.CA`. When that module does not
exist in the installed Ultralytics package, loading the model fails.

This file registers a minimal implementation at runtime via `sys.modules`.
"""

from __future__ import annotations

import sys
from types import ModuleType


def _build_ca_module() -> ModuleType:
    import torch
    import torch.nn as nn

    class h_sigmoid(nn.Module):
        def __init__(self, inplace: bool = True) -> None:
            super().__init__()
            self.relu = nn.ReLU6(inplace=inplace)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return self.relu(x + 3) / 6

    class h_swish(nn.Module):
        def __init__(self, inplace: bool = True) -> None:
            super().__init__()
            self.sigmoid = h_sigmoid(inplace=inplace)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return x * self.sigmoid(x)

    class CA(nn.Module):
        """
        Coordinate Attention (CA).

        Common signature used in many YOLO forks: CA(inp, reduction=32)
        Some forks use: CA(c1, c2=None, reduction=32)
        We accept extra args/kwargs to be tolerant of variant YAMLs.
        """

        def __init__(
            self,
            inp: int,
            c2: int | None = None,  # tolerate CA(c1, c2)
            reduction: int = 32,
            *args,
            **kwargs,
        ) -> None:
            super().__init__()
            # Most implementations output same channels as input.
            # If a variant passes c2, we ignore it and keep `inp` to match common CA.
            mip = max(8, inp // reduction)

            self.pool_h = nn.AdaptiveAvgPool2d((None, 1))
            self.pool_w = nn.AdaptiveAvgPool2d((1, None))

            self.conv1 = nn.Conv2d(inp, mip, kernel_size=1, stride=1, padding=0)
            self.bn1 = nn.BatchNorm2d(mip)
            self.act = h_swish()

            self.conv_h = nn.Conv2d(mip, inp, kernel_size=1, stride=1, padding=0)
            self.conv_w = nn.Conv2d(mip, inp, kernel_size=1, stride=1, padding=0)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            identity = x
            n, c, h, w = x.size()

            x_h = self.pool_h(x)  # (n, c, h, 1)
            x_w = self.pool_w(x).permute(0, 1, 3, 2)  # (n, c, w, 1)

            y = torch.cat([x_h, x_w], dim=2)  # (n, c, h+w, 1)
            y = self.conv1(y)
            y = self.bn1(y)
            y = self.act(y)

            x_h, x_w = torch.split(y, [h, w], dim=2)
            x_w = x_w.permute(0, 1, 3, 2)  # (n, mip, 1, w)

            a_h = self.conv_h(x_h).sigmoid()
            a_w = self.conv_w(x_w).sigmoid()

            out = identity * a_w * a_h
            return out

    m = ModuleType("ultralytics.nn.modules.CA")
    m.h_sigmoid = h_sigmoid
    m.h_swish = h_swish
    m.CA = CA
    return m


def ensure_ultralytics_ca() -> None:
    """
    Ensure `import ultralytics.nn.modules.CA` works.

    Must be called BEFORE importing/instantiating `ultralytics.YOLO(weights)`.
    """

    key = "ultralytics.nn.modules.CA"
    if key in sys.modules:
        return
    sys.modules[key] = _build_ca_module()

