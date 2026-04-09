# YOLO 模块

- **detector.py**：对外接口，`YOLODetector.detect(image_path)` 返回 `[{ class, confidence, bbox }]`。
- **model_loader.py**：统一加载 `best.pt`，便于切换权重与 GPU。
- **attention.py**：预留 CBAM 等注意力模块。
- **improved_model.py**：预留改进版 YOLO 结构。

使用前请将训练好的 **best.pt** 放到后端可访问路径（或设置 `YOLO_MODEL_PATH`）。
