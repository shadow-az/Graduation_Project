import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  List,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  addToRecordBook,
  bulkDeleteHistory,
  deleteHistory,
  getBatches,
  getHistory,
  getUsers,
} from "../services/api";
import type { AuthUser, DefectDetail, DetectionRecord as RecordType } from "../types";
import RecordImagePreview from "../components/RecordImagePreview";
import { CLASS_NAMES } from "../utils/defectColors";
import { useAuth } from "../contexts/AuthContext";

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

export default function History() {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_staff);

  const [data, setData] = useState<RecordType[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [defectType, setDefectType] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);
  const [autoDeleted, setAutoDeleted] = useState<number>(0);
  const [batches, setBatches] = useState<{ label: string; value: number }[]>([]);
  const [batchId, setBatchId] = useState<number | undefined>(undefined);
  const [users, setUsers] = useState<{ label: string; value: number }[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>(undefined);
  const [activeRecord, setActiveRecord] = useState<RecordType | null>(null);

  const refresh = () => {
    setLoading(true);
    getHistory({
      page,
      page_size: pageSize,
      defect_type: defectType,
      batch_id: batchId,
      user_id: isAdmin ? selectedUserId : undefined,
    })
      .then((res) => {
        setData(res.results);
        setTotal(res.count);
        setAutoDeleted(res.auto_deleted ?? 0);
        setSelectedRowKeys([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, [page, pageSize, defectType, batchId, selectedUserId, isAdmin]);

  useEffect(() => {
    getBatches()
      .then((res) => setBatches(res.results.map((b) => ({ label: b.name, value: b.id }))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    getUsers()
      .then((res: AuthUser[]) => {
        const normalUsers = res.filter((u) => !u.is_staff);
        setUsers(normalUsers.map((u) => ({ label: `${u.username}（ID: ${u.id}）`, value: u.id })));
      })
      .catch(() => {});
  }, [isAdmin]);

  const columns: ColumnsType<RecordType> = [
    { title: "图片ID", dataIndex: "image_id", width: 90 },
    ...(isAdmin
      ? [
          {
            title: "用户",
            key: "user",
            width: 160,
            render: (_: unknown, rec: RecordType) => rec.username ?? "—",
          },
        ]
      : []),
    {
      title: "检测结果",
      dataIndex: "image_path",
      width: 120,
      render: (_: unknown, rec: RecordType) => (
        <RecordImagePreview
          imagePath={rec.image_path}
          resultImagePath={rec.result_image_path}
          bbox={[]}
          defectType=""
          confidence={0}
        />
      ),
    },
    {
      title: "默认结果",
      key: "primary_defect",
      width: 160,
      render: (_: unknown, rec: RecordType) =>
        rec.primary_defect_type && rec.primary_confidence != null
          ? `${rec.primary_defect_type} (${(rec.primary_confidence * 100).toFixed(1)}%)`
          : rec.primary_defect_type ?? "未检出",
    },
    { title: "缺陷数", dataIndex: "defect_count", width: 90 },
    {
      title: "批次",
      dataIndex: "batch_name",
      width: 150,
      render: (v: string | null | undefined) => v ?? "—",
    },
    {
      title: "检测时间",
      dataIndex: "created_at",
      width: 150,
      render: (v: string) => formatDateTime(v),
    },
    {
      title: "操作",
      key: "actions",
      width: 260,
      render: (_: unknown, rec: RecordType) => (
        <Space wrap>
          <Button size="small" onClick={() => setActiveRecord(rec)}>
            查看具体缺陷
          </Button>
          <Button
            size="small"
            loading={addingId === rec.image_id}
            onClick={async () => {
              try {
                setAddingId(rec.image_id);
                await addToRecordBook(rec.image_id);
                message.success("已加入记录册");
              } catch (e: unknown) {
                message.error(e instanceof Error ? e.message : "加入记录册失败");
              } finally {
                setAddingId(null);
              }
            }}
          >
            加入记录册
          </Button>
          <Popconfirm
            title="确定删除这条历史记录？"
            okText="删除"
            cancelText="取消"
            onConfirm={async () => {
              try {
                setDeletingId(rec.image_id);
                await deleteHistory(rec.image_id);
                message.success("已删除");
                refresh();
              } catch (e: unknown) {
                message.error(e instanceof Error ? e.message : "删除失败");
              } finally {
                setDeletingId(null);
              }
            }}
          >
            <Button danger size="small" loading={deletingId === rec.image_id}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>
        检测历史
      </Title>
      <Card>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="历史自动清理规则"
          description={
            <span>
              系统会自动删除<strong>超过 7 天</strong>且<strong>未加入记录册</strong>的检测历史。
              {autoDeleted > 0 ? (
                <>
                  {" "}
                  本次已自动清理 <strong>{autoDeleted}</strong> 条。
                </>
              ) : null}
            </span>
          }
        />
        <div style={{ marginBottom: 16 }}>
          <Space wrap>
            <Select
              placeholder="按缺陷类型筛选"
              style={{ width: 200 }}
              value={defectType ?? ""}
              onChange={(v) => {
                setDefectType(v === "" ? undefined : v);
                setPage(1);
              }}
              options={DEFECT_OPTIONS}
            />
            <Select
              placeholder="按批次筛选"
              style={{ width: 240 }}
              value={batchId ?? -1}
              onChange={(v) => {
                setBatchId(v === -1 ? undefined : v);
                setPage(1);
              }}
              options={[{ label: "全部", value: -1 }, ...batches]}
            />
            {isAdmin ? (
              <Select
                placeholder="按用户筛选"
                style={{ width: 260 }}
                value={selectedUserId ?? -1}
                onChange={(v) => {
                  setSelectedUserId(v === -1 ? undefined : v);
                  setPage(1);
                }}
                options={[{ label: "全部用户", value: -1 }, ...users]}
              />
            ) : null}
            <Popconfirm
              title={`确定批量删除已选中的 ${selectedRowKeys.length} 条历史记录？`}
              okText="批量删除"
              cancelText="取消"
              disabled={selectedRowKeys.length === 0}
              onConfirm={async () => {
                try {
                  setBulkDeleting(true);
                  await bulkDeleteHistory(selectedRowKeys);
                  message.success(`已批量删除 ${selectedRowKeys.length} 条历史记录`);
                  refresh();
                } catch (e: unknown) {
                  message.error(e instanceof Error ? e.message : "批量删除失败");
                } finally {
                  setBulkDeleting(false);
                }
              }}
            >
              <Button danger disabled={selectedRowKeys.length === 0} loading={bulkDeleting}>
                批量删除{selectedRowKeys.length > 0 ? `（${selectedRowKeys.length}）` : ""}
              </Button>
            </Popconfirm>
          </Space>
        </div>
        <Table<RecordType>
          rowKey="image_id"
          rowSelection={{
            selectedRowKeys,
            onChange: (keys) => setSelectedRowKeys(keys.map((key) => Number(key))),
          }}
          loading={loading}
          columns={columns}
          dataSource={data}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t: number) => `共 ${t} 张`,
            onChange: (p, ps) => {
              setPage(p);
              if (typeof ps === "number") setPageSize(ps);
            },
          }}
        />
      </Card>

      <Modal
        title={activeRecord ? `图片 ${activeRecord.image_id} 的缺陷详情` : "缺陷详情"}
        open={!!activeRecord}
        footer={null}
        onCancel={() => setActiveRecord(null)}
        width={860}
      >
        {activeRecord ? (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Space wrap>
              <Tag color="blue">图片ID：{activeRecord.image_id}</Tag>
              <Tag>批次：{activeRecord.batch_name ?? "—"}</Tag>
              <Tag>缺陷数：{activeRecord.defect_count}</Tag>
            </Space>
            <DefectList defects={activeRecord.defects} />
          </Space>
        ) : null}
      </Modal>
    </div>
  );
}
