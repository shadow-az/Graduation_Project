import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { Layout as AntLayout, Menu, Typography, Space, Button } from "antd";
import {
  DashboardOutlined,
  PictureOutlined,
  HistoryOutlined,
  BookOutlined,
  TagsOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useAuth } from "../contexts/AuthContext";

const { Header, Content } = AntLayout;
const { Title, Text } = Typography;

const items = [
  { key: "/dashboard", icon: <DashboardOutlined />, label: "仪表盘" },
  { key: "/detect", icon: <PictureOutlined />, label: "图像检测" },
  { key: "/history", icon: <HistoryOutlined />, label: "检测历史" },
  { key: "/recordbook", icon: <BookOutlined />, label: "记录册" },
  { key: "/batches", icon: <TagsOutlined />, label: "批次管理" },
];

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const roleLabel = user?.is_staff ? "管理员" : "普通用户";

  return (
    <AntLayout style={{ minHeight: "100vh" }}>
      <Header style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <Title level={4} style={{ color: "#fff", margin: 0 }}>
          热轧钢板表面缺陷检测系统
        </Title>
        <Menu
          theme="dark"
          mode="horizontal"
          selectedKeys={[location.pathname]}
          items={items}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, minWidth: 0 }}
        />
        <div style={{ display: "flex", alignItems: "center" }}>
          {user ? (
            <Space align="center" size="middle">
              <Space align="center">
                <UserOutlined style={{ color: "#fff" }} />
                <Space
                  direction="vertical"
                  size={0}
                  style={{ lineHeight: 1 }}
                >
                  <Text style={{ color: "#fff", fontSize: 12 }}>
                    {user.username}
                  </Text>
                  <Text
                    type="secondary"
                    style={{ color: "rgba(255,255,255,0.75)", fontSize: 11 }}
                  >
                    {roleLabel}
                  </Text>
                </Space>
              </Space>
              <Button size="small" onClick={logout}>
                退出登录
              </Button>
            </Space>
          ) : (
            <Button
              size="small"
              type="primary"
              onClick={() => navigate("/auth/login")}
            >
              登录 / 注册
            </Button>
          )}
        </div>
      </Header>
      <Content style={{ padding: 24 }}>
        <Outlet />
      </Content>
    </AntLayout>
  );
}
