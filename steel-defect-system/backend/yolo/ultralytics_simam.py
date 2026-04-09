"""
Compatibility shim for models that reference `ultralytics.nn.modules.SimAM`.

Some custom YOLO weights embed a layer named `SimAM` (Simple, Parameter-Free Attention)
under the import path `ultralytics.nn.modules.SimAM`. When that module does not
exist in the installed Ultralytics package, loading the model fails.

This file registers a minimal implementation at runtime via `sys.modules`.
"""

from __future__ import annotations

import sys
from types import ModuleType


def _build_simam_module() -> ModuleType:
    import torch
    import torch.nn as nn

    class SimAM(nn.Module):
        """
        SimAM: Simple, Parameter-Free Attention Module.

        Common usage in many repos: SimAM(e_lambda=1e-4) or SimAM()
        We accept extra args/kwargs to be tolerant of variant YAMLs.
        """

        def __init__(self, e_lambda: float = 1e-4, *args, **kwargs) -> None:
            super().__init__()
            self.e_lambda = float(e_lambda)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            # x: (N, C, H, W)
            # energy-based attention (one of the most common open-source implementations)
            mean = x.mean(dim=(2, 3), keepdim=True)
            var = ((x - mean) ** 2).mean(dim=(2, 3), keepdim=True)
            y = (x - mean) ** 2 / (4 * (var + self.e_lambda)) + 0.5
            attn = torch.sigmoid(y)
            return x * attn

    m = ModuleType("ultralytics.nn.modules.SimAM")
    m.SimAM = SimAM
    return m


def ensure_ultralytics_simam() -> None:
    """Ensure common SimAM import paths work before loading weights."""

    mod = _build_simam_module()
    for key in ("ultralytics.nn.modules.SimAM", "ultralytics.nn.modules.simam"):
        if key not in sys.modules:
            sys.modules[key] = mod

