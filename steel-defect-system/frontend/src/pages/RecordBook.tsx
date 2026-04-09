import { useEffect, useState } from "react";
import { Card, Table, Typography, Button, Space, Popconfirm, message, Select, Modal, List, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { deleteRecordBookItem, getRecordBookFiltered } from "../services/api";
import type { DefectDetail, RecordBookItem } from "../types";
import RecordImagePreview from "../components/RecordImagePreview";
import { CLASS_NAMES } from "../utils/defectColors";

const { Title, Text } = Typography;

const DEFECT_OPTIONS = [
  { label: "全部", value: "" },
  ...CLASS_NAMES.map((t) => ({ label: t, value: t })),
];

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

function DefectList({ defects }: { defects: DefectDetail[] }) {
  if (!defects.length) return <Text type="secondary">该图片未检测到缺陷</Text>;
  return (
    <List
      dataSource={defects}
      renderItem={(defect, index) => (
        <List.Item>
          <Space size={16} align="start" style={{ width: "100%" }}>
            <RecordImagePreview
              imagePath={defect.original_image_path ?? defect.image_path ?? defect.result_image_path ?? ""}
              resultImagePath={defect.result_image_path ?? defect.image_path ?? undefined}
              bbox={defect.bbox ?? []}
              defectType={defect.defect_type}
              confidence={defect.confidence}
              width={160}
              height={108}
            />
            <Space direction="vertical" size={4} style={{ width: "100%" }}>
              <Space wrap>
                <Tag color="blue">缺陷 #{index + 1}</Tag>
                <Tag>{defect.defect_type}</Tag>
                <Tag color="gold">置信度 {(defect.confidence * 100).toFixed(1)}%</Tag>
              </Space>
              <Text type="secondary">边界框：[{defect.bbox.join(", ")}]</Text>
              <Text type="secondary">记录时间：{formatDateTime(defect.created_at)}</Text>
            </Space>
          </Space>
        </List.Item>
      )}
    />
  );
}

export default function RecordBook() {
  const [data, setData] = useState<RecordBookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [defectType, setDefectType] = useState<string | undefined>(undefined);
  const [activeItem, setActiveItem] = useState<RecordBookItem | null>(null);

  const refresh = () => {
    setLoading(true);
    getRecordBookFiltered({ defect_type: defectType }).then((res) => setData(res.results)).finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, [defectType]);

  const columns: ColumnsType<RecordBookItem> = [
    {
      title: "记录册ID",
      key: "display_index",
      width: 90,
      render: (_: unknown, __: RecordBookItem, index: number) => (pageSafeIndex(index, data.length)),
    },
    { title: "图片ID", dataIndex: ["image", "image_id"], width: 90, render: (v: number | null | undefined, item: RecordBookItem) => v ?? item.image.id ?? "—" },
    {
      title: "检测结果",
      dataIndex: ["image", "image_path"],
      width: 120,
      render: (_: unknown, item: RecordBookItem) => (
        <RecordImagePreview imagePath={item.image.image_path} resultImagePath={item.image.result_image_path} bbox={[]} defectType="" confidence={0} />
      ),
    },
    {
      title: "默认结果",
      key: "primary",
      width: 160,
      render: (_: unknown, item: RecordBookItem) =>
        item.image.primary_defect_type && item.image.primary_confidence != null
          ? `${item.image.primary_defect_type} (${(item.image.primary_confidence * 100).toFixed(1)}%)`
          : item.image.primary_defect_type ?? "未检出",
    },
    { title: "缺陷数", dataIndex: ["image", "defect_count"], width: 90 },
    { title: "检测时间", dataIndex: ["image", "created_at"], width: 150, render: (v: string) => formatDateTime(v) },
    { title: "加入记录册时间", dataIndex: "created_at", width: 160, render: (v: string) => formatDateTime(v) },
    {
      title: "操作",
      key: "actions",
      width: 220,
      render: (_: unknown, item: RecordBookItem) => (
        <Space wrap>
          <Button size="small" onClick={() => setActiveItem(item)}>查看具体缺陷</Button>
          <Popconfirm
            title="从记录册移除这条记录？"
            okText="移除"
            cancelText="取消"
            onConfirm={async () => {
              await deleteRecordBookItem(item.id);
              message.success("已从记录册移除");
              refresh();
            }}
          >
            <Button danger size="small">删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>记录册</Title>
      <Card>
        <div style={{ marginBottom: 16 }}>
          <Select placeholder="按缺陷类型筛选" style={{ width: 200 }} value={defectType ?? ""} onChange={(v) => setDefectType(v === "" ? undefined : v)} options={DEFECT_OPTIONS} />
        </div>
        <Table<RecordBookItem> rowKey="id" loading={loading} columns={columns} dataSource={data} pagination={{ pageSize: 10 }} />
      </Card>

      <Modal title={activeItem ? `记录册图片 ${activeItem.image.image_id ?? activeItem.image.id} 的缺陷详情` : "缺陷详情"} open={!!activeItem} footer={null} onCancel={() => setActiveItem(null)} width={860}>
        {activeItem ? (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Space wrap>
              <Tag color="blue">图片ID：{activeItem.image.image_id ?? activeItem.image.id}</Tag>
              <Tag>批次：{activeItem.image.batch_name ?? activeItem.image.batch?.name ?? "—"}</Tag>
              <Tag>缺陷数：{activeItem.image.defect_count}</Tag>
            </Space>
            <DefectList defects={activeItem.image.defects} />
          </Space>
        ) : null}
      </Modal>
    </div>
  );
}

function pageSafeIndex(index: number, total: number): number {
  return total === 0 ? 0 : index + 1;
}
