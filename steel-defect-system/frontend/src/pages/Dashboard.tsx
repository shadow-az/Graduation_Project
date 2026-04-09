import { useEffect, useState } from "react";
import { Card, Row, Col, Statistic, Table, Typography, Spin, Tag } from "antd";
import { getStatistics } from "../services/api";
import type { StatisticsResponse } from "../types";
import { useAuth } from "../contexts/AuthContext";
import PieChart from "../components/PieChart";

const { Title, Text } = Typography;

/** 同一行两列卡片等高、内容垂直居中 */
const statCardStyle: React.CSSProperties = {
  height: "100%",
  minHeight: 120,
};
const statCardBodyStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-start",
  minHeight: 88,
};
const chartRowCardStyle: React.CSSProperties = {
  height: "100%",
  minHeight: 320,
};
const chartRowBodyStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 280,
};

export default function Dashboard() {
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    getStatistics()
      .then(setStats)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  const columns = [
    { title: "缺陷类型", dataIndex: "defect_type", key: "defect_type" },
    { title: "检测次数", dataIndex: "count", key: "count" },
  ];

  const scopeLabel = user?.is_staff ? "全局统计（管理员）" : "仅统计当前用户的检测记录";

  const tableData = stats?.by_defect_type_7d ?? stats?.by_defect_type ?? [];
  const pieData = (stats?.by_defect_type_7d ?? []).map((x) => ({
    label: x.defect_type,
    value: x.count,
  }));

  return (
    <div>
      <Title level={4} style={{ marginBottom: 8 }}>
        仪表盘
      </Title>
      <Text type="secondary" style={{ display: "block", marginBottom: 24 }}>
        <Tag color={user?.is_staff ? "geekblue" : "green"}>{user?.is_staff ? "管理员视角" : "用户视角"}</Tag>
        {scopeLabel}
      </Text>

      {/* 第一行：总检测 | 近 7 天检测 */}
      <Row gutter={[24, 24]} align="stretch">
        <Col xs={24} md={12}>
          <Card style={statCardStyle} styles={{ body: statCardBodyStyle }}>
            <Statistic title="总检测次数" value={stats?.total_detections ?? 0} />
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card style={statCardStyle} styles={{ body: statCardBodyStyle }}>
            <Statistic title="近 7 天检测次数" value={stats?.last7d_detections ?? 0} />
          </Card>
        </Col>
      </Row>

      {/* 第二行：饼状图 | 近 7 天统计分布 */}
      <Row gutter={[24, 24]} align="stretch" style={{ marginTop: 24 }}>
        <Col xs={24} md={12}>
          <Card title="近 7 天缺陷占比" style={chartRowCardStyle} styles={{ body: chartRowBodyStyle }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "center",
                gap: 24,
                width: "100%",
              }}
            >
              <PieChart data={pieData} size={200} />
              <div style={{ fontSize: 12, color: "#666", minWidth: 140 }}>
                {(stats?.by_defect_type_7d ?? []).slice(0, 8).map((x) => (
                  <div key={x.defect_type} style={{ marginBottom: 8 }}>
                    <strong>{x.defect_type}</strong>：{x.count}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="近 7 天按缺陷类型统计" style={chartRowCardStyle} styles={{ body: { paddingTop: 16 } }}>
            <Table
              size="small"
              dataSource={tableData}
              columns={columns}
              rowKey="defect_type"
              pagination={false}
              scroll={{ y: 240 }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
