# API 说明

Base URL: `http://127.0.0.1:8000/api/`（开发时前端通过 Vite 代理转发 `/api`）

## 1. 图像检测

**POST** `/api/detect/`

- **Content-Type**: `multipart/form-data`
- **Body**: 表单字段 `image`（文件）

**响应示例**:

```json
{
  "detections": [
    {
      "class": "scratch",
      "confidence": 0.91,
      "bbox": [100, 120, 200, 260]
    }
  ]
}
```

**cURL 示例**:

```bash
curl -X POST http://127.0.0.1:8000/api/detect/ -F "image=@/path/to/steel.jpg"
```

---

## 2. 检测历史

**GET** `/api/history/`

- **Query**:
  - `defect_type`（可选）：按缺陷类型筛选
  - `page`：页码，默认 1
  - `page_size`：每页条数，默认 10

**响应示例**:

```json
{
  "count": 100,
  "page": 1,
  "page_size": 10,
  "results": [
    {
      "id": 1,
      "image_path": "media/xxx.jpg",
      "defect_type": "scratch",
      "confidence": 0.91,
      "bbox": [100, 120, 200, 260],
      "created_at": "2024-01-15T10:30:00Z"
    }
  ]
}
```

---

## 3. 统计

**GET** `/api/statistics/`

**响应示例**:

```json
{
  "total_detections": 256,
  "by_defect_type": [
    { "defect_type": "scratch", "count": 120 },
    { "defect_type": "inclusion", "count": 80 }
  ]
}
```
