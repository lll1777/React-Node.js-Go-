import React, { useState } from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { Layout, Menu, theme } from 'antd';
import {
  DashboardOutlined,
  ShoppingOutlined,
  DatabaseOutlined,
  CarOutlined,
  BellOutlined,
  StockOutlined,
} from '@ant-design/icons';
import Dashboard from './pages/Dashboard';
import OrderManagement from './pages/OrderManagement';
import InventoryManagement from './pages/InventoryManagement';
import LogisticsTracking from './pages/LogisticsTracking';
import AlertManagement from './pages/AlertManagement';
import ReplenishmentManagement from './pages/ReplenishmentManagement';

const { Header, Sider, Content } = Layout;

const App: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  const menuItems = [
    {
      key: '/',
      icon: <DashboardOutlined />,
      label: <Link to="/">数据大屏</Link>,
    },
    {
      key: '/orders',
      icon: <ShoppingOutlined />,
      label: <Link to="/orders">订单管理</Link>,
    },
    {
      key: '/inventory',
      icon: <DatabaseOutlined />,
      label: <Link to="/inventory">库存管理</Link>,
    },
    {
      key: '/logistics',
      icon: <CarOutlined />,
      label: <Link to="/logistics">物流追踪</Link>,
    },
    {
      key: '/alerts',
      icon: <BellOutlined />,
      label: <Link to="/alerts">库存预警</Link>,
    },
    {
      key: '/replenishment',
      icon: <StockOutlined />,
      label: <Link to="/replenishment">智能补货</Link>,
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider 
        collapsible 
        collapsed={collapsed} 
        onCollapse={(value) => setCollapsed(value)}
      >
        <div style={{
          height: 32,
          margin: 16,
          background: 'rgba(255, 255, 255, 0.2)',
          borderRadius: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'white',
          fontSize: collapsed ? 12 : 14,
          fontWeight: 'bold',
        }}>
          {collapsed ? 'EC' : '电商履约平台'}
        </div>
        <Menu
          theme="dark"
          selectedKeys={[location.pathname]}
          mode="inline"
          items={menuItems}
        />
      </Sider>
      <Layout>
        <Header style={{ 
          padding: 0, 
          background: colorBgContainer,
          display: 'flex',
          alignItems: 'center',
          paddingLeft: 24,
          fontSize: 18,
          fontWeight: 500,
        }}>
          电商智能库存与订单履约平台
        </Header>
        <Content
          style={{
            margin: '24px 16px',
            padding: 24,
            minHeight: 280,
            background: colorBgContainer,
            borderRadius: borderRadiusLG,
          }}
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/orders" element={<OrderManagement />} />
            <Route path="/inventory" element={<InventoryManagement />} />
            <Route path="/logistics" element={<LogisticsTracking />} />
            <Route path="/alerts" element={<AlertManagement />} />
            <Route path="/replenishment" element={<ReplenishmentManagement />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
};

export default App;
