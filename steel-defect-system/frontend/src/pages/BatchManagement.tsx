import { useEffect, useMemo, useState } from "react";
import { Card, Table, Typography, Button, Space, Modal, Input, message, Tag, Drawer, Statistic, Row, Col, Switch } from "antd";
import type { ColumnsType } from "antd/es/table";
import { createBatch, deleteBatch, getBatchImages, getBatchStats, getBatches } from "../services/api";
import type { Batch, BatchImage, BatchStatsResponse } from "../types";
import RecordImagePreview from "../components/RecordImagePreview";

const { Title, Text } = Typography;

function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${day} ${h}:${min}`;
  } catch {
    return "—";
  }
}

export default function BatchManagement() {
  const [data, setData] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeBatch, setActiveBatch] = useState<Batch | null>(null);
  const [stats, setStats] = useState<BatchStatsResponse | null>(null);
  const [images, setImages] = useState<BatchImage[]>([]);
  const [onlyDefect, setOnlyDefect] = useState(true);

  const refresh = () => {
    setLoading(true);
    getBatches().then((res) => setData(res.results)).finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, []);

  const openBatch = async (b: Batch) => {
    setActiveBatch(b);
    setDrawerOpen(true);
    setStats(null);
    setImages([]);
    try {
      setStats(await getBatchStats(b.id));
    } catch (e: unknown) {
      message.error(e instanceof Error ? e.message : "获取批次统计失败");
    }
    try {
      const res = await getBatchImages(b.id, { only_defect: onlyDefect });
      setImages(res.results);
    } catch (e: unknown) {
      message.error(e instanceof Error ? e.message : "获取批次图片失败");
    }
  };

  useEffect(() => {
    if (!activeBatch) return;
    getBatchImages(activeBatch.id, { only_defect: onlyDefect }).then((res) => setImages(res.results)).catch(() => {});
  }, [onlyDefect, activeBatch]);

  const yieldLabel = useMemo(() => {
    if (!stats) return "—";
    return `${(stats.yield_rate * 100).toFixed(2)}%`;
  }, [stats]);

  const columns: ColumnsType<Batch> = [
    { title: "批次ID", dataIndex: "id", width: 90 },
    { title: "批次名称", dataIndex: "name", width: 200 },
    { title: "创建用户", dataIndex: "created_by_username", width: 140, render: (v: string | null | undefined) => v ?? "—" },
    { title: "备注", dataIndex: "note", ellipsis: true },
    { title: "创建时间", dataIndex: "created_at", width: 160, render: (v: string) => formatDateTime(v) },
    {
      title: "操作",
      key: "actions",
      width: 220,
      render: (_: unknown, b: Batch) => (
        <Space>
          <Button size="small" type="primary" onClick={() => openBatch(b)}>质量分析/追溯</Button>
          <Button
            danger
            size="small"
            onClick={async () => {
              try {
                await deleteBatch(b.id);
                message.success("批次已删除");
                refresh();
              } catch (e: unknown) {
                message.error(e instanceof Error ? e.message : "删除批次失败（可能已有图片）");
              }
            }}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>批次管理</Title>
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Button type="primary" onClick={() => setCreateOpen(true)}>新建批次</Button>
          <Text type="secondary">用于批量检测归档、良率分析与问题追溯</Text>
        </Space>
        <Table<Batch> rowKey="id" loading={loading} columns={columns} dataSource={data} pagination={{ pageSize: 10 }} />
      </Card>

      <Modal
        title="新建批次"
        open={createOpen}
        okText="创建"
        cancelText="取消"
        onCancel={() => setCreateOpen(false)}
        onOk={async () => {
          if (!name.trim()) {
            message.warning("请输入批次名称");
            return;
          }
          try {
            await createBatch({ name: name.trim(), note: note.trim() });
            message.success("批次已创建");
            setName("");
            setNote("");
            setCreateOpen(false);
            refresh();
          } catch (e: unknown) {
            message.error(e instanceof Error ? e.message : "创建批次失败");
          }
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="批次名称（必填）" />
          <Input.TextArea value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（可选）" rows={3} />
        </div>
      </Modal>

      <Drawer title={activeBatch ? `批次追溯：${activeBatch.name}` : "批次追溯"} open={drawerOpen} onClose={() => setDrawerOpen(false)} width={920}>
        <Row gutter={[16, 16]}>
          <Col span={6}><Statistic title="总图片数" value={stats?.total_images ?? 0} /></Col>
          <Col span={6}><Statistic title="缺陷图片数" value={stats?.defect_images ?? 0} /></Col>
          <Col span={6}><Statistic title="良品图片数" value={stats?.ok_images ?? 0} /></Col>
          <Col span={6}><Statistic title="良率" value={yieldLabel} /></Col>
        </Row>

        <Card style={{ marginTop: 16 }} title="缺陷分布（按缺陷类型）">
          <Space wrap>
            {(stats?.by_defect_type ?? []).map((x) => (
              <Tag key={x.defect_type} color={x.count > 0 ? "blue" : "default"}>{x.defect_type}：{x.count}</Tag>
            ))}
          </Space>
        </Card>

        <Card
          style={{ marginTop: 16 }}
          title="问题追溯（图片列表）"
          extra={<Space><span style={{ fontSize: 12, color: "#666" }}>仅看有缺陷</span><Switch checked={onlyDefect} onChange={setOnlyDefect} /></Space>}
        >
          <Table<BatchImage>
            rowKey="image_id"
            size="small"
            dataSource={images}
            pagination={{ pageSize: 8 }}
            columns={[
              { title: "图片ID", dataIndex: "image_id", width: 90, render: (v: number | null | undefined, img: BatchImage) => v ?? img.id ?? "—" },
              {
                title: "结果图",
                dataIndex: "image_path",
                width: 120,
                render: (_: unknown, img: BatchImage) => (
                  <RecordImagePreview imagePath={img.image_path} resultImagePath={img.result_image_path ?? null} bbox={[]} defectType="" confidence={0} width={80} height={56} />
                ),
              },
              { title: "创建用户", dataIndex: "username", width: 120, render: (v: string | null | undefined) => v ?? "—" },
              { title: "缺陷数", dataIndex: "defect_count", width: 90 },
              { title: "模型", dataIndex: "model_key", width: 100 },
              { title: "推理(ms)", dataIndex: "inference_time_ms", width: 90, render: (v: number | null | undefined) => (v ? v.toFixed(0) : "—") },
              { title: "检测时间", dataIndex: "created_at", width: 160, render: (v: string) => formatDateTime(v) },
            ]}
          />
        </Card>
      </Drawer>
    </div>
  );
}
