import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Card, Modal, Form, Input, InputNumber, 
  Select, Tag, Space, message, Popconfirm, Descriptions,
  Statistic, Row, Col, Progress, Badge
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  SearchOutlined,
  LockOutlined,
  UnlockOutlined,
  PlusOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { inventoryService, warehouseService, alertService } from '../services/api';
import type { Inventory, Warehouse, InventoryAlert } from '../types';

const { Option } = Select;
const { TextArea } = Input;

const InventoryManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [inventories, setInventories] = useState<Inventory[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedInventory, setSelectedInventory] = useState<Inventory | null>(null);
  const [searchForm] = Form.useForm();
  const [stats, setStats] = useState({
    totalInventory: 0,
    availableInventory: 0,
    lockedInventory: 0,
    lowStockItems: 0,
  });

  const loadInventories = async (params?: any) => {
    setLoading(true);
    try {
      const [invRes, whRes] = await Promise.all([
        inventoryService.getInventories({
          page,
          pageSize,
          ...params,
        }),
        warehouseService.getWarehouses(),
      ]);
      
      if (invRes.data.success && invRes.data.data) {
        setInventories(invRes.data.data.items);
        setTotal(invRes.data.data.total);
      }
      
      if (whRes.data.success && whRes.data.data) {
        setWarehouses(whRes.data.data);
      }
    } catch (error) {
      message.error('加载库存数据失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const mockWarehouses: Warehouse[] = [
      { id: 'WH001', name: '华东仓库', code: 'WH-HD', province: '浙江省', city: '杭州市', address: '杭州市西湖区文三路100号', capacity: 50000, status: 'active' },
      { id: 'WH002', name: '华北仓库', code: 'WH-HB', province: '北京市', city: '北京市', address: '北京市朝阳区建国路88号', capacity: 40000, status: 'active' },
      { id: 'WH003', name: '华南仓库', code: 'WH-HN', province: '广东省', city: '广州市', address: '广州市天河区珠江新城', capacity: 35000, status: 'active' },
    ];

    const productNames = ['iPhone 15 Pro', 'MacBook Air', 'AirPods Pro', 'iPad Pro', 'Apple Watch', 'Magic Keyboard', 'Magic Mouse', 'Mac Mini'];
    const skuPrefixes = ['SKU-IP', 'SKU-MB', 'SKU-AP', 'SKU-IPD', 'SKU-AW', 'SKU-MK', 'SKU-MM', 'SKU-MMI'];

    const mockInventories: Inventory[] = Array.from({ length: 20 }, (_, i) => {
      const prodIndex = i % productNames.length;
      const whIndex = Math.floor(i / 8);
      const totalQty = Math.floor(Math.random() * 1000) + 100;
      const lockedQty = Math.floor(Math.random() * 50);
      const warningThreshold = Math.floor(Math.random() * 50) + 20;
      
      return {
        id: `INV${String(i + 1).padStart(6, '0')}`,
        productId: `P${String(1000 + i).padStart(6, '0')}`,
        productName: productNames[prodIndex],
        sku: `${skuPrefixes[prodIndex]}${String(Math.floor(Math.random() * 1000)).padStart(4, '0')}`,
        warehouseId: mockWarehouses[Math.min(whIndex, mockWarehouses.length - 1)].id,
        warehouseName: mockWarehouses[Math.min(whIndex, mockWarehouses.length - 1)].name,
        totalQuantity: totalQty,
        availableQuantity: totalQty - lockedQty,
        lockedQuantity: lockedQty,
        warningThreshold,
        lastUpdated: dayjs().subtract(Math.floor(Math.random() * 7), 'day').toISOString(),
      };
    });

    let totalInv = 0;
    let availableInv = 0;
    let lockedInv = 0;
    let lowStock = 0;

    mockInventories.forEach(inv => {
      totalInv += inv.totalQuantity;
      availableInv += inv.availableQuantity;
      lockedInv += inv.lockedQuantity;
      if (inv.availableQuantity <= inv.warningThreshold) {
        lowStock++;
      }
    });

    setStats({
      totalInventory: totalInv,
      availableInventory: availableInv,
      lockedInventory: lockedInv,
      lowStockItems: lowStock,
    });

    setWarehouses(mockWarehouses);
    setInventories(mockInventories);
    setTotal(100);
  };

  useEffect(() => {
    loadInventories();
  }, [page]);

  const handleSearch = (values: any) => {
    loadInventories(values);
  };

  const handleReset = () => {
    searchForm.resetFields();
    loadInventories();
  };

  const getInventoryStatus = (inventory: Inventory) => {
    if (inventory.availableQuantity === 0) {
      return { color: 'red', text: '缺货', icon: <ExclamationCircleOutlined /> };
    }
    if (inventory.availableQuantity <= inventory.warningThreshold) {
      return { color: 'orange', text: '库存不足', icon: <ExclamationCircleOutlined /> };
    }
    return { color: 'green', text: '正常', icon: <CheckCircleOutlined /> };
  };

  const columns: ColumnsType<Inventory> = [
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
      title: '总库存',
      dataIndex: 'totalQuantity',
      key: 'totalQuantity',
      width: 100,
      render: (val: number) => <span style={{ fontWeight: 'bold' }}>{val}</span>,
    },
    {
      title: '可用库存',
      dataIndex: 'availableQuantity',
      key: 'availableQuantity',
      width: 100,
      render: (val: number, record: Inventory) => {
        const isLow = val <= record.warningThreshold;
        return (
          <span style={{ color: isLow ? '#ff4d4f' : '#52c41a', fontWeight: 'bold' }}>
            {val}
          </span>
        );
      },
    },
    {
      title: '锁定库存',
      dataIndex: 'lockedQuantity',
      key: 'lockedQuantity',
      width: 100,
      render: (val: number) => (
        <Tag color="orange" icon={<LockOutlined />}>{val}</Tag>
      ),
    },
    {
      title: '库存状态',
      key: 'status',
      width: 120,
      render: (_, record) => {
        const status = getInventoryStatus(record);
        return <Tag color={status.color}>{status.icon} {status.text}</Tag>;
      },
    },
    {
      title: '预警阈值',
      dataIndex: 'warningThreshold',
      key: 'warningThreshold',
      width: 100,
    },
    {
      title: '最后更新',
      dataIndex: 'lastUpdated',
      key: 'lastUpdated',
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
            onClick={() => {
              setSelectedInventory(record);
              setDetailModalVisible(true);
            }}
          >
            详情
          </Button>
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
              title="总库存"
              value={stats.totalInventory}
              valueStyle={{ color: '#1890ff' }}
              prefix={<DatabaseOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="可用库存"
              value={stats.availableInventory}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="锁定库存"
              value={stats.lockedInventory}
              valueStyle={{ color: '#faad14' }}
              prefix={<LockOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="库存预警"
              value={stats.lowStockItems}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<ExclamationCircleOutlined />}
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
          <Form.Item name="sku" label="SKU">
            <Input placeholder="请输入SKU" style={{ width: 180 }} />
          </Form.Item>
          <Form.Item name="productName" label="商品名称">
            <Input placeholder="请输入商品名称" style={{ width: 150 }} />
          </Form.Item>
          <Form.Item name="warehouseId" label="仓库">
            <Select placeholder="请选择仓库" style={{ width: 150 }} allowClear>
              {warehouses.map(wh => (
                <Option key={wh.id} value={wh.id}>{wh.name}</Option>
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
          dataSource={inventories}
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
        title="库存详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            关闭
          </Button>,
        ]}
        width={700}
      >
        {selectedInventory && (
          <div>
            <Descriptions title="库存信息" bordered column={2}>
              <Descriptions.Item label="商品名称">{selectedInventory.productName}</Descriptions.Item>
              <Descriptions.Item label="SKU">{selectedInventory.sku}</Descriptions.Item>
              <Descriptions.Item label="仓库">{selectedInventory.warehouseName}</Descriptions.Item>
              <Descriptions.Item label="商品ID">{selectedInventory.productId}</Descriptions.Item>
              <Descriptions.Item label="总库存数量">
                <span style={{ fontWeight: 'bold', fontSize: 16 }}>{selectedInventory.totalQuantity}</span>
              </Descriptions.Item>
              <Descriptions.Item label="可用库存">
                <span style={{ 
                  fontWeight: 'bold', 
                  fontSize: 16,
                  color: selectedInventory.availableQuantity <= selectedInventory.warningThreshold ? '#ff4d4f' : '#52c41a'
                }}>
                  {selectedInventory.availableQuantity}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="锁定库存">
                <Tag color="orange" icon={<LockOutlined />}>{selectedInventory.lockedQuantity}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="预警阈值">{selectedInventory.warningThreshold}</Descriptions.Item>
              <Descriptions.Item label="库存状态" span={2}>
                {(() => {
                  const status = getInventoryStatus(selectedInventory);
                  return <Tag color={status.color} style={{ fontSize: 14, padding: '4px 12px' }}>
                    {status.icon} {status.text}
                  </Tag>;
                })()}
              </Descriptions.Item>
              <Descriptions.Item label="最后更新" span={2}>
                {dayjs(selectedInventory.lastUpdated).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
            </Descriptions>

            <div style={{ marginTop: 24 }}>
              <h4 style={{ marginBottom: 16 }}>库存分布</h4>
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>可用库存</span>
                  <span style={{ fontWeight: 'bold' }}>
                    {selectedInventory.availableQuantity} / {selectedInventory.totalQuantity}
                  </span>
                </div>
                <Progress 
                  percent={Math.round((selectedInventory.availableQuantity / selectedInventory.totalQuantity) * 100)} 
                  strokeColor="#52c41a"
                  format={() => `${Math.round((selectedInventory.availableQuantity / selectedInventory.totalQuantity) * 100)}%`}
                />
              </div>
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>锁定库存</span>
                  <span style={{ fontWeight: 'bold' }}>
                    {selectedInventory.lockedQuantity} / {selectedInventory.totalQuantity}
                  </span>
                </div>
                <Progress 
                  percent={Math.round((selectedInventory.lockedQuantity / selectedInventory.totalQuantity) * 100)} 
                  strokeColor="#faad14"
                  format={() => `${Math.round((selectedInventory.lockedQuantity / selectedInventory.totalQuantity) * 100)}%`}
                />
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>安全库存</span>
                  <span style={{ fontWeight: 'bold' }}>
                    预警阈值: {selectedInventory.warningThreshold}
                  </span>
                </div>
                <Progress 
                  percent={Math.min(100, Math.round((selectedInventory.availableQuantity / selectedInventory.warningThreshold) * 100))} 
                  strokeColor={selectedInventory.availableQuantity >= selectedInventory.warningThreshold ? '#52c41a' : '#ff4d4f'}
                  status={selectedInventory.availableQuantity >= selectedInventory.warningThreshold ? 'normal' : 'exception'}
                  format={() => selectedInventory.availableQuantity >= selectedInventory.warningThreshold ? '充足' : '不足'}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default InventoryManagement;
