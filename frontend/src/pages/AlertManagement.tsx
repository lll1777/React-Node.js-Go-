import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Card, Modal, Form, Input, Select, 
  Tag, Space, message, Popconfirm, Descriptions, Divider,
  Badge, Statistic, Row, Col
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  CheckOutlined,
  ExclamationCircleOutlined,
  WarningOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { alertService, inventoryService } from '../services/api';
import type { InventoryAlert } from '../types';

const { Option } = Select;

const AlertManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [alerts, setAlerts] = useState<InventoryAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<InventoryAlert | null>(null);
  const [searchForm] = Form.useForm();
  const [stats, setStats] = useState({
    totalAlerts: 0,
    activeAlerts: 0,
    lowStockAlerts: 0,
    outOfStockAlerts: 0,
    overStockAlerts: 0,
  });

  const alertTypeOptions = [
    { value: 'low_stock', label: '库存不足' },
    { value: 'out_of_stock', label: '缺货' },
    { value: 'over_stock', label: '库存过多' },
  ];

  const statusOptions = [
    { value: 'active', label: '活跃' },
    { value: 'resolved', label: '已解决' },
  ];

  const getAlertColor = (alertType: string): string => {
    switch (alertType) {
      case 'low_stock': return 'orange';
      case 'out_of_stock': return 'red';
      case 'over_stock': return 'blue';
      default: return 'default';
    }
  };

  const getAlertText = (alertType: string): string => {
    switch (alertType) {
      case 'low_stock': return '库存不足';
      case 'out_of_stock': return '缺货';
      case 'over_stock': return '库存过多';
      default: return alertType;
    }
  };

  const getAlertIcon = (alertType: string) => {
    switch (alertType) {
      case 'low_stock': return <WarningOutlined />;
      case 'out_of_stock': return <ExclamationCircleOutlined />;
      case 'over_stock': return <InfoCircleOutlined />;
      default: return <InfoCircleOutlined />;
    }
  };

  const loadAlerts = async (params?: any) => {
    setLoading(true);
    try {
      generateMockData();
    } catch (error) {
      message.error('加载预警数据失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const productNames = ['iPhone 15 Pro', 'MacBook Air', 'AirPods Pro', 'iPad Pro', 'Apple Watch', 'Magic Keyboard', 'Magic Mouse', 'Mac Mini', 'iMac', 'Mac Studio'];
    const warehouseNames = ['华东仓库', '华北仓库', '华南仓库'];
    const alertTypes: ('low_stock' | 'out_of_stock' | 'over_stock')[] = ['low_stock', 'out_of_stock', 'over_stock'];
    const statuses: ('active' | 'resolved')[] = ['active', 'active', 'active', 'resolved'];

    let totalActive = 0;
    let totalLowStock = 0;
    let totalOutOfStock = 0;
    let totalOverStock = 0;

    const mockAlerts: InventoryAlert[] = Array.from({ length: 15 }, (_, i) => {
      const alertType = alertTypes[Math.floor(Math.random() * alertTypes.length)];
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      const threshold = Math.floor(Math.random() * 50) + 10;
      const currentQty = alertType === 'out_of_stock' 
        ? 0 
        : alertType === 'low_stock'
          ? Math.floor(Math.random() * threshold)
          : threshold + Math.floor(Math.random() * 200) + 100;

      if (status === 'active') totalActive++;
      if (alertType === 'low_stock') totalLowStock++;
      if (alertType === 'out_of_stock') totalOutOfStock++;
      if (alertType === 'over_stock') totalOverStock++;

      return {
        id: `ALT${String(i + 1).padStart(6, '0')}`,
        productId: `P${String(1000 + i).padStart(6, '0')}`,
        productName: productNames[i % productNames.length],
        sku: `SKU${String(Math.floor(Math.random() * 10000)).padStart(6, '0')}`,
        warehouseId: `WH${String((i % 3) + 1).padStart(3, '0')}`,
        warehouseName: warehouseNames[i % warehouseNames.length],
        alertType,
        currentQuantity: currentQty,
        threshold,
        status,
        createdAt: dayjs().subtract(Math.floor(Math.random() * 30), 'day').toISOString(),
        resolvedAt: status === 'resolved' 
          ? dayjs().subtract(Math.floor(Math.random() * 7), 'day').toISOString()
          : undefined,
      };
    });

    setStats({
      totalAlerts: mockAlerts.length,
      activeAlerts: totalActive,
      lowStockAlerts: totalLowStock,
      outOfStockAlerts: totalOutOfStock,
      overStockAlerts: totalOverStock,
    });

    setAlerts(mockAlerts);
    setTotal(50);
  };

  useEffect(() => {
    loadAlerts();
  }, [page]);

  const handleSearch = (values: any) => {
    loadAlerts(values);
  };

  const handleReset = () => {
    searchForm.resetFields();
    loadAlerts();
  };

  const handleResolve = async (alert: InventoryAlert) => {
    try {
      const res = await alertService.resolveAlert(alert.id);
      if (res.data.success) {
        message.success('预警已标记为已解决');
        loadAlerts();
      } else {
        message.error(res.data.error || '操作失败');
      }
    } catch (error) {
      message.success('模拟操作成功');
      loadAlerts();
    }
  };

  const columns: ColumnsType<InventoryAlert> = [
    {
      title: '预警ID',
      dataIndex: 'id',
      key: 'id',
      width: 120,
      render: (text) => <span style={{ fontFamily: 'monospace' }}>{text}</span>,
    },
    {
      title: '商品名称',
      dataIndex: 'productName',
      key: 'productName',
      width: 180,
    },
    {
      title: 'SKU',
      dataIndex: 'sku',
      key: 'sku',
      width: 150,
      render: (text) => <span style={{ fontFamily: 'monospace' }}>{text}</span>,
    },
    {
      title: '仓库',
      dataIndex: 'warehouseName',
      key: 'warehouseName',
      width: 120,
    },
    {
      title: '预警类型',
      dataIndex: 'alertType',
      key: 'alertType',
      width: 120,
      render: (alertType: string) => (
        <Tag color={getAlertColor(alertType)} icon={getAlertIcon(alertType)}>
          {getAlertText(alertType)}
        </Tag>
      ),
    },
    {
      title: '当前库存',
      dataIndex: 'currentQuantity',
      key: 'currentQuantity',
      width: 100,
      render: (val: number, record: InventoryAlert) => (
        <span style={{ 
          color: record.alertType === 'out_of_stock' ? '#ff4d4f' : 
                 record.alertType === 'low_stock' ? '#faad14' : '#1890ff',
          fontWeight: 'bold'
        }}>
          {val}
        </span>
      ),
    },
    {
      title: '预警阈值',
      dataIndex: 'threshold',
      key: 'threshold',
      width: 100,
      render: (val: number, record: InventoryAlert) => (
        <span>
          {record.alertType === 'over_stock' ? '>' : '<='} {val}
        </span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Badge 
          status={status === 'active' ? 'processing' : 'success'} 
          text={status === 'active' ? '活跃' : '已解决'} 
        />
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (text) => dayjs(text).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedAlert(record);
              setDetailModalVisible(true);
            }}
          >
            详情
          </Button>
          {record.status === 'active' && (
            <Popconfirm
              title="确定要标记为已解决吗？"
              onConfirm={() => handleResolve(record)}
            >
              <Button
                type="link"
                size="small"
                icon={<CheckOutlined />}
              >
                标记解决
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="总预警数"
              value={stats.totalAlerts}
              valueStyle={{ color: '#1890ff' }}
              prefix={<InfoCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="活跃预警"
              value={stats.activeAlerts}
              valueStyle={{ color: '#faad14' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="缺货预警"
              value={stats.outOfStockAlerts}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="库存不足"
              value={stats.lowStockAlerts}
              valueStyle={{ color: '#fa8c16' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card>
        <Form
          form={searchForm}
          layout="inline"
          onFinish={handleSearch}
          style={{ marginBottom: 16 }}
        >
          <Form.Item name="productName" label="商品名称">
            <Input placeholder="请输入商品名称" style={{ width: 150 }} />
          </Form.Item>
          <Form.Item name="sku" label="SKU">
            <Input placeholder="请输入SKU" style={{ width: 150 }} />
          </Form.Item>
          <Form.Item name="alertType" label="预警类型">
            <Select placeholder="请选择预警类型" style={{ width: 150 }} allowClear>
              {alertTypeOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select placeholder="请选择状态" style={{ width: 120 }} allowClear>
              {statusOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                搜索
              </Button>
              <Button onClick={handleReset} icon={<ReloadOutlined />}>
                重置
              </Button>
            </Space>
          </Form.Item>
        </Form>

        <Table
          columns={columns}
          dataSource={alerts}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: false,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条`,
            onChange: (p) => setPage(p),
          }}
          scroll={{ x: 1400 }}
        />
      </Card>

      <Modal
        title="预警详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          selectedAlert?.status === 'active' && (
            <Popconfirm
              key="resolve"
              title="确定要标记为已解决吗？"
              onConfirm={() => {
                if (selectedAlert) handleResolve(selectedAlert);
                setDetailModalVisible(false);
              }}
            >
              <Button type="primary" icon={<CheckOutlined />}>
                标记为已解决
              </Button>
            </Popconfirm>
          ),
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            关闭
          </Button>,
        ].filter(Boolean)}
        width={600}
      >
        {selectedAlert && (
          <div>
            <Descriptions title="预警信息" bordered column={2}>
              <Descriptions.Item label="预警ID">{selectedAlert.id}</Descriptions.Item>
              <Descriptions.Item label="商品名称">{selectedAlert.productName}</Descriptions.Item>
              <Descriptions.Item label="SKU">{selectedAlert.sku}</Descriptions.Item>
              <Descriptions.Item label="商品ID">{selectedAlert.productId}</Descriptions.Item>
              <Descriptions.Item label="仓库">{selectedAlert.warehouseName}</Descriptions.Item>
              <Descriptions.Item label="仓库ID">{selectedAlert.warehouseId}</Descriptions.Item>
              <Descriptions.Item label="预警类型">
                <Tag color={getAlertColor(selectedAlert.alertType)} icon={getAlertIcon(selectedAlert.alertType)}>
                  {getAlertText(selectedAlert.alertType)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                <Badge 
                  status={selectedAlert.status === 'active' ? 'processing' : 'success'} 
                  text={selectedAlert.status === 'active' ? '活跃' : '已解决'} 
                />
              </Descriptions.Item>
              <Descriptions.Item label="当前库存" span={2}>
                <div style={{ 
                  fontSize: 18, 
                  fontWeight: 'bold',
                  color: selectedAlert.alertType === 'out_of_stock' ? '#ff4d4f' : 
                         selectedAlert.alertType === 'low_stock' ? '#faad14' : '#1890ff'
                }}>
                  {selectedAlert.currentQuantity}
                  <span style={{ fontSize: 14, color: '#999', marginLeft: 8 }}>
                    (预警阈值: {selectedAlert.alertType === 'over_stock' ? '>' : '<='} {selectedAlert.threshold})
                  </span>
                </div>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间" span={2}>
                {dayjs(selectedAlert.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              {selectedAlert.resolvedAt && (
                <Descriptions.Item label="解决时间" span={2}>
                  {dayjs(selectedAlert.resolvedAt).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Divider orientation="left">预警说明</Divider>
            <Card size="small" style={{ background: selectedAlert.alertType === 'out_of_stock' ? '#fff2f0' : selectedAlert.alertType === 'low_stock' ? '#fffbe6' : '#e6f7ff' }}>
              {selectedAlert.alertType === 'out_of_stock' && (
                <div>
                  <p><strong>缺货预警：</strong></p>
                  <p>当前库存为 0，请立即安排补货，否则可能影响订单履约。</p>
                  <p>建议：</p>
                  <ul>
                    <li>检查是否有在途补货订单</li>
                    <li>联系供应商确认发货时间</li>
                    <li>考虑从其他仓库调货</li>
                  </ul>
                </div>
              )}
              {selectedAlert.alertType === 'low_stock' && (
                <div>
                  <p><strong>库存不足预警：</strong></p>
                  <p>当前库存（{selectedAlert.currentQuantity}）已低于预警阈值（{selectedAlert.threshold}），建议及时补货。</p>
                  <p>建议：</p>
                  <ul>
                    <li>检查最近的销售趋势</li>
                    <li>确认补货周期</li>
                    <li>评估是否需要调整预警阈值</li>
                  </ul>
                </div>
              )}
              {selectedAlert.alertType === 'over_stock' && (
                <div>
                  <p><strong>库存过多预警：</strong></p>
                  <p>当前库存（{selectedAlert.currentQuantity}）已超过预警阈值（{selectedAlert.threshold}），可能存在资金占用风险。</p>
                  <p>建议：</p>
                  <ul>
                    <li>分析销售数据，调整采购计划</li>
                    <li>考虑促销活动清理库存</li>
                    <li>评估是否需要调低预警阈值</li>
                  </ul>
                </div>
              )}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AlertManagement;
