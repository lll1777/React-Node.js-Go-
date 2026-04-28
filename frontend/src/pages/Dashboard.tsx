import React, { useState, useEffect } from 'react';
import { 
  Card, Row, Col, Statistic, Table, Tag, Spin, message 
} from 'antd';
import {
  ShoppingCartOutlined,
  DatabaseOutlined,
  DollarOutlined,
  BellOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import dayjs from 'dayjs';
import { dashboardService, orderService, inventoryService, alertService } from '../services/api';
import type { TrendData, WarehouseStat, ProductStat, OrderStatus, InventoryAlert } from '../types';

const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalOrders: 0,
    pendingOrders: 0,
    shippedOrders: 0,
    completedOrders: 0,
    totalRevenue: 0,
    totalInventory: 0,
    lowStockItems: 0,
    activeAlerts: 0,
  });
  const [orderTrend, setOrderTrend] = useState<TrendData[]>([]);
  const [inventoryTrend, setInventoryTrend] = useState<TrendData[]>([]);
  const [warehouseStats, setWarehouseStats] = useState<WarehouseStat[]>([]);
  const [topProducts, setTopProducts] = useState<ProductStat[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<InventoryAlert[]>([]);

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

  const getStatusColor = (status: OrderStatus): string => {
    const statusColors: Record<OrderStatus, string> = {
      pending_payment: 'orange',
      paid: 'blue',
      pending_fulfillment: 'gold',
      fulfilling: 'cyan',
      shipped: 'purple',
      delivered: 'green',
      completed: 'success',
      pending_refund: 'orange',
      refunding: 'magenta',
      refunded: 'red',
      cancelled: 'default',
    };
    return statusColors[status] || 'default';
  };

  const getStatusText = (status: OrderStatus): string => {
    const statusTexts: Record<OrderStatus, string> = {
      pending_payment: '待支付',
      paid: '已支付',
      pending_fulfillment: '待履约',
      fulfilling: '履约中',
      shipped: '已发货',
      delivered: '已送达',
      completed: '已完成',
      pending_refund: '待退款',
      refunding: '退款中',
      refunded: '已退款',
      cancelled: '已取消',
    };
    return statusTexts[status] || status;
  };

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [dashboardRes, ordersRes, alertsRes] = await Promise.all([
        dashboardService.getDashboardData(),
        orderService.getOrders({ page: 1, pageSize: 10 }),
        alertService.getAlerts({ page: 1, pageSize: 10, status: 'active' }),
      ]);

      if (dashboardRes.data.success && dashboardRes.data.data) {
        const data = dashboardRes.data.data;
        setStats({
          totalOrders: data.totalOrders,
          pendingOrders: data.pendingOrders,
          shippedOrders: data.shippedOrders,
          completedOrders: data.completedOrders,
          totalRevenue: data.totalRevenue,
          totalInventory: data.totalInventory,
          lowStockItems: data.lowStockItems,
          activeAlerts: data.activeAlerts,
        });
        setOrderTrend(data.orderTrend);
        setInventoryTrend(data.inventoryTrend);
        setWarehouseStats(data.warehouseStats);
        setTopProducts(data.topProducts);
      }

      if (ordersRes.data.success && ordersRes.data.data) {
        setRecentOrders(ordersRes.data.data.items);
      }

      if (alertsRes.data.success && alertsRes.data.data) {
        setRecentAlerts(alertsRes.data.data.items);
      }
    } catch (error) {
      message.error('加载数据失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const now = dayjs();
    const trendData = Array.from({ length: 7 }, (_, i) => ({
      date: now.subtract(6 - i, 'day').format('MM-DD'),
      value: Math.floor(Math.random() * 200) + 100,
    }));

    const inventoryTrendData = Array.from({ length: 7 }, (_, i) => ({
      date: now.subtract(6 - i, 'day').format('MM-DD'),
      value: Math.floor(Math.random() * 5000) + 10000,
    }));

    const warehouseData: WarehouseStat[] = [
      { warehouseId: 'WH001', warehouseName: '华东仓库', totalInventory: 15000, availableInventory: 12000, lockedInventory: 3000, utilizationRate: 0.75 },
      { warehouseId: 'WH002', warehouseName: '华北仓库', totalInventory: 12000, availableInventory: 10000, lockedInventory: 2000, utilizationRate: 0.6 },
      { warehouseId: 'WH003', warehouseName: '华南仓库', totalInventory: 8000, availableInventory: 6500, lockedInventory: 1500, utilizationRate: 0.65 },
    ];

    const productsData: ProductStat[] = [
      { productId: 'P001', productName: 'iPhone 15 Pro', sku: 'SKU001', totalSales: 500, totalRevenue: 500000, inventoryQuantity: 200 },
      { productId: 'P002', productName: 'MacBook Air', sku: 'SKU002', totalSales: 300, totalRevenue: 300000, inventoryQuantity: 150 },
      { productId: 'P003', productName: 'AirPods Pro', sku: 'SKU003', totalSales: 800, totalRevenue: 160000, inventoryQuantity: 50 },
    ];

    setStats({
      totalOrders: 12580,
      pendingOrders: 156,
      shippedOrders: 342,
      completedOrders: 11890,
      totalRevenue: 15800000,
      totalInventory: 35000,
      lowStockItems: 23,
      activeAlerts: 8,
    });
    setOrderTrend(trendData);
    setInventoryTrend(inventoryTrendData);
    setWarehouseStats(warehouseData);
    setTopProducts(productsData);
  };

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const orderColumns = [
    {
      title: '订单号',
      dataIndex: 'orderNo',
      key: 'orderNo',
      width: 180,
    },
    {
      title: '客户',
      dataIndex: 'customerName',
      key: 'customerName',
      width: 100,
    },
    {
      title: '金额',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      width: 100,
      render: (val: number) => `¥${val.toFixed(2)}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: OrderStatus) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
      ),
    },
  ];

  const alertColumns = [
    {
      title: '商品',
      dataIndex: 'productName',
      key: 'productName',
      width: 150,
    },
    {
      title: 'SKU',
      dataIndex: 'sku',
      key: 'sku',
      width: 100,
    },
    {
      title: '仓库',
      dataIndex: 'warehouseName',
      key: 'warehouseName',
      width: 100,
    },
    {
      title: '类型',
      dataIndex: 'alertType',
      key: 'alertType',
      width: 100,
      render: (type: string) => (
        <Tag color={type === 'low_stock' ? 'orange' : type === 'out_of_stock' ? 'red' : 'blue'}>
          {type === 'low_stock' ? '库存不足' : type === 'out_of_stock' ? '缺货' : '库存过多'}
        </Tag>
      ),
    },
    {
      title: '当前库存',
      dataIndex: 'currentQuantity',
      key: 'currentQuantity',
      width: 100,
    },
  ];

  return (
    <Spin spinning={loading}>
      <div>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="总订单数"
                value={stats.totalOrders}
                prefix={<ShoppingCartOutlined />}
                valueStyle={{ color: '#3f8600' }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="待处理订单"
                value={stats.pendingOrders}
                prefix={<ClockCircleOutlined />}
                valueStyle={{ color: '#cf1322' }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="总营收"
                value={stats.totalRevenue}
                prefix={<DollarOutlined />}
                suffix="元"
                precision={0}
                valueStyle={{ color: '#1890ff' }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="活跃预警"
                value={stats.activeAlerts}
                prefix={<BellOutlined />}
                valueStyle={{ color: '#faad14' }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={12}>
            <Card title="订单趋势">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={orderTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" stroke="#1890ff" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="库存趋势">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={inventoryTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#52c41a" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={12}>
            <Card title="仓库库存分布">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={warehouseStats.map(w => ({
                      name: w.warehouseName,
                      value: w.totalInventory,
                    }))}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {warehouseStats.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="热销商品">
              <Table
                dataSource={topProducts}
                rowKey="productId"
                pagination={false}
                size="small"
                columns={[
                  { title: '商品名称', dataIndex: 'productName', key: 'productName' },
                  { title: 'SKU', dataIndex: 'sku', key: 'sku', width: 100 },
                  { title: '销量', dataIndex: 'totalSales', key: 'totalSales', width: 80 },
                  { 
                    title: '营收', 
                    dataIndex: 'totalRevenue', 
                    key: 'totalRevenue',
                    width: 100,
                    render: (v: number) => `¥${v.toLocaleString()}`
                  },
                ]}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={12}>
            <Card title="最近订单">
              <Table
                dataSource={recentOrders}
                rowKey="id"
                pagination={false}
                size="small"
                columns={orderColumns}
              />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="库存预警">
              <Table
                dataSource={recentAlerts}
                rowKey="id"
                pagination={false}
                size="small"
                columns={alertColumns}
              />
            </Card>
          </Col>
        </Row>
      </div>
    </Spin>
  );
};

export default Dashboard;
