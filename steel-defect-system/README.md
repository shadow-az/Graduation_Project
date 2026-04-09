# 基于改进 YOLOv11 的热轧钢板表面缺陷检测系统

## 项目结构

```
steel-defect-system/
├── frontend/          # React + TypeScript + Ant Design
├── backend/           # Django + DRF + SQLite
│   ├── api/           # 接口、序列化、路由
│   ├── services/      # 业务逻辑（检测服务）
│   └── yolo/          # YOLO 检测与模型扩展（CBAM 占位）
└── docs/              # API 与流程说明
```

## 后端（Django）

### 环境与依赖

- Python 3.10+
- 默认使用 SQLite，无需单独安装数据库

```bash
cd backend
pip install -r requirements.txt
```

### 配置

- 数据库：默认使用 `backend/db.sqlite3`；可通过环境变量 `SQLITE_DB_PATH` 指定其他路径。
- YOLO 模型：将训练好的 `best.pt` 放在后端可访问路径，并设置 `YOLO_MODEL_PATH`（默认 `best.pt`）。

### 迁移与运行

```bash
cd backend
python manage.py migrate
python manage.py runserver
```

###创建管理员
```bash
cd backend
python manage.py createsuperuser
```

- 接口地址：`http://127.0.0.1:8000/api/`

## 前端（React）

```bash
cd frontend
npm install
npm run dev
```

- 开发地址：`http://localhost:3000`，已配置代理将 `/api`、`/media` 转发到后端。

## 功能概览

- **仪表盘**：总检测次数、按缺陷类型统计。
- **图像检测**：上传图片 → 调用检测 API → 展示 bbox 与置信度。
- **实时检测**：预留摄像头与后续 WebSocket 接入。
- **检测历史**：分页表格，按缺陷类型筛选。

## 文档

- `docs/API.md`：接口说明与示例。
- `docs/WORKFLOW.md`：检测流程与扩展说明。

## 扩展

- **模型改进**：在 `yolo/attention.py`、`yolo/improved_model.py` 中接入 CBAM 等模块，并在 `yolo/detector.py` 中切换为改进模型。
- **异步与 GPU**：推理已通过 Ultralytics 支持 GPU；可结合 Celery 做异步任务与队列。
- **WebSocket**：在 `backend/urls.py` 与 ASGI 中挂载 WebSocket，供实时检测页逐帧上报与结果推送。
