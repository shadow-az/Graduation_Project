# 检测流程说明

1. **前端**：用户在「图像检测」页上传图片，点击「开始检测」。
2. **API**：请求 `POST /api/detect/`，携带 `multipart/form-data` 的 `image` 文件。
3. **视图**：`DetectView` 只做参数校验，调用 `detect_image_service(image)`。
4. **服务层**：  
   - 将上传文件保存到 `MEDIA_ROOT`；  
   - 使用 `YOLODetector().detect(absolute_path)` 进行推理；  
   - 将每条检测结果写入 `DetectionRecord`；  
   - 返回 `{ detections: [{ class, confidence, bbox }] }`。
5. **YOLO 模块**：`YOLODetector` 使用 `ultralytics` 加载 `best.pt`，对图像路径做推理，解析 `boxes` 与 `names`，返回统一结构的列表。
6. **前端**：展示检测结果列表，并在图片上绘制 bbox 与置信度。

扩展方向：  
- 将 `yolo/attention.py`、`yolo/improved_model.py` 接入 CBAM 等改进结构；  
- 实时检测页通过 WebSocket 推送视频帧并在后端做逐帧检测。
