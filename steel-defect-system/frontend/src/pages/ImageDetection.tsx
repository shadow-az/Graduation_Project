import { useState, useRef, useEffect } from "react";
import {
  Upload,
  Button,
  Card,
  List,
  Typography,
  message,
  Spin,
  Row,
  Col,
  Space,
  Select,
  Modal,
  Input,
  Progress,
} from "antd";
import { InboxOutlined, ZoomInOutlined, ZoomOutOutlined, SaveOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import type { UploadFile } from "antd";
import { createBatch, detectImage, getBatches, getModels } from "../services/api";
import type { Batch, DetectionResult } from "../types";
import { useDetectionResult } from "../contexts/DetectionResultContext";
import { classToIndex, colorForIndex } from "../utils/defectColors";

const { Dragger } = Upload;
const { Title, Text } = Typography;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

function buildBatchLabel(batch: Batch): string {
  return batch.created_by_username ? `${batch.name} (${batch.created_by_username})` : batch.name;
}

export default function ImageDetection() {
  const { lastResult, setLastResult, clearLastResult } = useDetectionResult();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectionResult[]>([]);
  const [inferenceTimeMs, setInferenceTimeMs] = useState<number | null>(null);
  const [batchResults, setBatchResults] = useState<
    {
      name: string;
      previewUrl: string;
      isResultImagePath: boolean;
      detections: DetectionResult[];
      inferenceTimeMs: number | null;
    }[]
  >([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [models, setModels] = useState<{ label: string; value: string }[]>([
    { label: "默认模型", value: "default" },
    { label: "CBAM 模型", value: "cbam" },
  ]);
  const [modelKey, setModelKey] = useState<string>("default");
  const [batches, setBatches] = useState<{ label: string; value: number }[]>([]);
  const [batchId, setBatchId] = useState<number | undefined>(undefined);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [newBatchName, setNewBatchName] = useState("");
  const [newBatchNote, setNewBatchNote] = useState("");
  const [zoom, setZoom] = useState(1);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // 从上下文恢复上次检测结果（跳转回本页时仍显示）
  useEffect(() => {
    // 先恢复批量结果（若存在）
    if (lastResult.batchResults?.length) {
      setBatchResults(lastResult.batchResults);
      const idx = Math.min(
        Math.max(0, lastResult.activeIndex ?? 0),
        lastResult.batchResults.length - 1,
      );
      setActiveIndex(idx);
      // 这里 batchResults 都是稳定 URL（/media/...），无需重绘 canvas
      const it = lastResult.batchResults[idx];
      setPreviewUrl(it.previewUrl);
      setDetections(it.detections);
      setInferenceTimeMs(it.inferenceTimeMs);
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      return;
    }
    // 再恢复单张结果
    if (lastResult.previewUrl && lastResult.detections.length > 0) {
      setPreviewUrl(lastResult.previewUrl);
      setDetections(lastResult.detections);
      setInferenceTimeMs(lastResult.inferenceTimeMs);
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }, []);

  useEffect(() => {
    getModels()
      .then((res) => {
        const opts = res.models.map((m) => ({
          label: m.key === "default" ? "默认模型" : m.key,
          value: m.key,
        }));
        if (opts.length) setModels(opts);
        if (opts.find((o) => o.value === "default")) setModelKey("default");
        else setModelKey(opts[0]?.value ?? "default");
      })
      .catch(() => {
        // ignore: keep local defaults
      });
  }, []);

  useEffect(() => {
    getBatches()
      .then((res) => {
        setBatches(res.results.map((b) => ({ label: buildBatchLabel(b), value: b.id })));
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const onImageLoad = () => {
    const img = imgRef.current;
    if (img && img.naturalWidth) setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
  };

  const persistPreviewState = (opts: {
    previewUrl: string | null;
    isResultImagePath: boolean;
    detections: DetectionResult[];
    inferenceTimeMs: number | null;
    batchResults: typeof batchResults;
    activeIndex: number;
  }) => {
    const persistentBatch = opts.batchResults.filter((r) => r.isResultImagePath);
    const safeIndex =
      persistentBatch.length > 0
        ? Math.min(Math.max(0, opts.activeIndex), persistentBatch.length - 1)
        : 0;
    const current = persistentBatch[safeIndex];
    setLastResult({
      previewUrl: current?.previewUrl ?? opts.previewUrl,
      isResultImagePath: Boolean(current?.isResultImagePath ?? opts.isResultImagePath),
      detections: current?.detections ?? opts.detections,
      inferenceTimeMs: current?.inferenceTimeMs ?? opts.inferenceTimeMs,
      batchResults: persistentBatch,
      activeIndex: safeIndex,
    });
  };

  const applyPreview = (item: {
    previewUrl: string;
    isResultImagePath: boolean;
    detections: DetectionResult[];
    inferenceTimeMs: number | null;
  }) => {
    setPreviewUrl(item.previewUrl);
    setDetections(item.detections);
    setInferenceTimeMs(item.inferenceTimeMs);
    setImgSize(null);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (!item.isResultImagePath) {
      setTimeout(() => {
        const img = imgRef.current;
        if (img) {
          img.onload = () => {
            setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
            drawBoxes(img, item.detections);
          };
          img.src = item.previewUrl;
        }
      }, 50);
    }
  };

  const drawBoxes = (img: HTMLImageElement, results: DetectionResult[]) => {
    const canvas = canvasRef.current;
    if (!canvas || !results.length) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const lineWidth = 1.5;
    const fontSize = 10;
    const labelPadding = 4;
    ctx.font = `${fontSize}px sans-serif`;
    results.forEach((d) => {
      const [x1, y1, x2, y2] = d.bbox;
      const idx = classToIndex(d.class);
      const color = colorForIndex(idx);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      const label = `${idx} ${(d.confidence * 100).toFixed(1)}%`;
      const tw = ctx.measureText(label).width;
      const th = fontSize + 2;
      const lw = tw + 6;
      const lh = th + labelPadding;
      const lx = Math.max(0, Math.min(w - lw, x1));
      const drawAbove = y1 >= lh + 4;
      const ly = drawAbove
        ? Math.max(0, y1 - lh - 2)
        : Math.min(h - lh, y2 + 2);
      ctx.fillStyle = color;
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, lx + 3, ly + th);
    });
  };

  const handleDetect = async () => {
    const files = fileList.map((f) => f.originFileObj).filter(Boolean) as File[];
    if (!files.length) {
      message.warning("请先选择图片");
      return;
    }
    setLoading(true);
    setDetections([]);
    setInferenceTimeMs(null);
    setProgress({ done: 0, total: files.length });
    try {
      const results: {
        name: string;
        previewUrl: string;
        isResultImagePath: boolean;
        detections: DetectionResult[];
        inferenceTimeMs: number | null;
      }[] = [];

      // 批量逐张检测：每张都缓存结果，预览可切换
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const res = await detectImage(file, modelKey, batchId);
        setProgress({ done: i + 1, total: files.length });
        if (res.result_image_path) {
          results.push({
            name: file.name,
            previewUrl: `/${res.result_image_path}`,
            isResultImagePath: true,
            detections: res.detections,
            inferenceTimeMs: res.inference_time_ms ?? null,
          });
        } else {
          results.push({
            name: file.name,
            previewUrl: URL.createObjectURL(file),
            isResultImagePath: false,
            detections: res.detections,
            inferenceTimeMs: res.inference_time_ms ?? null,
          });
        }
      }
      setBatchResults(results);
      const idx = results.length ? results.length - 1 : 0;
      setActiveIndex(idx);
      if (results[idx]) applyPreview(results[idx]);
      persistPreviewState({
        previewUrl: results[idx]?.previewUrl ?? null,
        isResultImagePath: Boolean(results[idx]?.isResultImagePath),
        detections: results[idx]?.detections ?? [],
        inferenceTimeMs: results[idx]?.inferenceTimeMs ?? null,
        batchResults: results,
        activeIndex: idx,
      });
      message.success(`批量检测完成：共 ${files.length} 张图片`);
    } catch (e: unknown) {
      message.error(e instanceof Error ? e.message : "检测请求失败");
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  const handleZoomIn = () => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP));
  const handleZoomOut = () => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP));

  const handleSaveImage = async () => {
    if (!previewUrl) {
      message.warning("暂无检测结果可保存");
      return;
    }
    try {
      if (previewUrl.startsWith("/")) {
        const a = document.createElement("a");
        a.href = previewUrl;
        a.download = `detection_result_${Date.now()}.jpg`;
        a.target = "_blank";
        a.rel = "noopener";
        a.click();
        message.success("图片已保存");
        return;
      }
      const img = imgRef.current;
      const canvas = canvasRef.current;
      if (!img || !img.complete || !canvas) {
        message.warning("图像未就绪，请稍后再试");
        return;
      }
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      if (canvas.width > 0 && canvas.height > 0) ctx.drawImage(canvas, 0, 0);
      const dataUrl = off.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `detection_result_${Date.now()}.png`;
      a.click();
      message.success("图片已保存");
    } catch (e) {
      message.error("保存失败");
    }
  };

  const clearFiles = () => {
    // 释放本地 blob URL，避免内存泄漏
    batchResults.forEach((r) => {
      if (!r.isResultImagePath && r.previewUrl.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(r.previewUrl);
        } catch {
          // ignore
        }
      }
    });
    setBatchResults([]);
    setActiveIndex(0);
    setFileList([]);
    setPreviewUrl(null);
    setDetections([]);
    setInferenceTimeMs(null);
    setImgSize(null);
    clearLastResult();
  };

  const hasResult = previewUrl != null || detections.length > 0;

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>
        图像检测
      </Title>
      <Card style={{ marginBottom: 24 }}>
        <div style={{ marginBottom: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "#666", fontSize: 12 }}>选择模型</span>
          <Select
            style={{ width: 220 }}
            value={modelKey}
            options={models}
            onChange={(v) => setModelKey(v)}
          />
          <span style={{ color: "#666", fontSize: 12, marginLeft: 8 }}>选择批次</span>
          <Select
            style={{ width: 260 }}
            placeholder="可选：归属到某个批次"
            allowClear
            value={batchId}
            options={batches}
            onChange={(v) => setBatchId(v)}
          />
          <Button onClick={() => setBatchModalOpen(true)}>新建批次</Button>
        </div>
        <Dragger
          fileList={fileList}
          multiple
          accept="image/*"
          beforeUpload={(file) => {
            setFileList((prev) => [
              ...prev,
              { uid: `${Date.now()}_${file.name}`, name: file.name, status: "done", originFileObj: file },
            ]);
            return false;
          }}
          onRemove={(file) => {
            setFileList((prev) => prev.filter((x) => x.uid !== file.uid));
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined style={{ fontSize: 48, color: "#1890ff" }} />
          </p>
          <p className="ant-upload-text">点击或拖拽图片到此处</p>
        </Dragger>
        <Button
          type="primary"
          size="large"
          onClick={handleDetect}
          loading={loading}
          style={{ marginTop: 16 }}
        >
          开始检测
        </Button>
        <Button style={{ marginTop: 16, marginLeft: 12 }} onClick={clearFiles} disabled={loading}>
          清空已选
        </Button>
        {progress && (
          <div style={{ marginTop: 12 }}>
            <Progress percent={Math.round((progress.done / progress.total) * 100)} />
          </div>
        )}
      </Card>

      <Modal
        title="新建批次"
        open={batchModalOpen}
        okText="创建"
        cancelText="取消"
        onCancel={() => setBatchModalOpen(false)}
        onOk={async () => {
          if (!newBatchName.trim()) {
            message.warning("请输入批次名称");
            return;
          }
          try {
            const b = await createBatch({ name: newBatchName.trim(), note: newBatchNote.trim() });
            setBatches((prev) => [{ label: buildBatchLabel(b), value: b.id }, ...prev]);
            setBatchId(b.id);
            setNewBatchName("");
            setNewBatchNote("");
            setBatchModalOpen(false);
            message.success("批次已创建");
          } catch (e: unknown) {
            message.error(e instanceof Error ? e.message : "创建批次失败");
          }
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Input value={newBatchName} onChange={(e) => setNewBatchName(e.target.value)} placeholder="批次名称（必填）" />
          <Input.TextArea
            value={newBatchNote}
            onChange={(e) => setNewBatchNote(e.target.value)}
            placeholder="备注（可选）"
            rows={3}
          />
        </div>
      </Modal>

      {hasResult && (
        <Row gutter={24}>
          <Col span={14}>
            <Card>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "nowrap",
                  marginBottom: 12,
                }}
              >
                <Text strong style={{ flex: "0 0 auto" }}>结果预览</Text>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 6,
                  }}
                >
                  {batchResults.length > 1 && (
                    <Space
                      align="center"
                      size={4}
                      style={{ padding: "2px 6px", background: "#fafafa", borderRadius: 6 }}
                    >
                      <Button
                        size="small"
                        icon={<LeftOutlined />}
                        onClick={() => {
                          const next = Math.max(0, activeIndex - 1);
                          setActiveIndex(next);
                          applyPreview(batchResults[next]);
                          persistPreviewState({
                            previewUrl: batchResults[next]?.previewUrl ?? null,
                            isResultImagePath: Boolean(batchResults[next]?.isResultImagePath),
                            detections: batchResults[next]?.detections ?? [],
                            inferenceTimeMs: batchResults[next]?.inferenceTimeMs ?? null,
                            batchResults,
                            activeIndex: next,
                          });
                        }}
                        disabled={activeIndex <= 0}
                      />
                      <span style={{ fontSize: 12, color: "#666" }}>
                        第 <strong>{activeIndex + 1}</strong> / {batchResults.length} 张
                      </span>
                      <Button
                        size="small"
                        icon={<RightOutlined />}
                        onClick={() => {
                          const next = Math.min(batchResults.length - 1, activeIndex + 1);
                          setActiveIndex(next);
                          applyPreview(batchResults[next]);
                          persistPreviewState({
                            previewUrl: batchResults[next]?.previewUrl ?? null,
                            isResultImagePath: Boolean(batchResults[next]?.isResultImagePath),
                            detections: batchResults[next]?.detections ?? [],
                            inferenceTimeMs: batchResults[next]?.inferenceTimeMs ?? null,
                            batchResults,
                            activeIndex: next,
                          });
                        }}
                        disabled={activeIndex >= batchResults.length - 1}
                      />
                    </Space>
                  )}
                  {(detections.length > 0 || inferenceTimeMs != null) && (
                    <span style={{ fontSize: 12, color: "#666" }}>
                      缺陷数: <strong>{detections.length}</strong>
                      {inferenceTimeMs != null && (
                        <>
                          {" | "}
                          推理: {inferenceTimeMs.toFixed(0)}ms
                          {" | "}
                          FPS: {(1000 / inferenceTimeMs).toFixed(1)}
                        </>
                      )}
                    </span>
                  )}
                  <Space.Compact>
                    <Button
                      icon={<ZoomOutOutlined />}
                      onClick={handleZoomOut}
                      disabled={zoom <= MIN_ZOOM}
                      title="缩小"
                    />
                    <Button
                      icon={<ZoomInOutlined />}
                      onClick={handleZoomIn}
                      disabled={zoom >= MAX_ZOOM}
                      title="放大"
                    />
                    <Button type="primary" icon={<SaveOutlined />} onClick={handleSaveImage} title="保存图片" />
                  </Space.Compact>
                </div>
              </div>
              <div
                style={{
                  overflow: "auto",
                  maxHeight: "70vh",
                  display: "inline-block",
                }}
              >
                <div
                  style={{
                    display: "inline-block",
                    width: imgSize ? imgSize.w * zoom : undefined,
                    height: imgSize ? imgSize.h * zoom : undefined,
                    transform: `scale(${zoom})`,
                    transformOrigin: "top left",
                  }}
                >
                  <div style={{ position: "relative", display: "inline-block" }}>
                    <img
                      ref={imgRef}
                      src={previewUrl ?? undefined}
                      alt="preview"
                      style={{ maxWidth: "none", display: "block", verticalAlign: "top" }}
                      crossOrigin="anonymous"
                      onLoad={onImageLoad}
                    />
                    <canvas
                      ref={canvasRef}
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        pointerEvents: "none",
                      }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </Col>
          <Col span={10}>
            <Card title="检测明细">
              <div style={{ fontSize: 11, color: "#888", marginBottom: 8 }}>
                类别编号: 0 crazing · 1 inclusion · 2 patches · 3 pitted_surface · 4 rolled-in_scale · 5 scratches
              </div>
              {loading ? (
                <Spin />
              ) : (
                <List
                  dataSource={detections}
                  renderItem={(d) => (
                    <List.Item>
                      <Text strong>编号 {classToIndex(d.class)}</Text> — 置信度 {(d.confidence * 100).toFixed(1)}%，
                      bbox: [{d.bbox.join(", ")}]
                    </List.Item>
                  )}
                />
              )}
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
}
