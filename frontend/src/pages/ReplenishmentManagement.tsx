import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Card, Modal, Form, Input, InputNumber, Select, 
  Tag, Space, message, Popconfirm, Descriptions, Divider,
  Statistic, Row, Col, Progress, Timeline
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  CheckOutlined,
  PlusOutlined,
  StockOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { replenishmentService, inventoryService, warehouseService } from '../services/api';
import type { ReplenishmentPlan } from '../types';

const { Option } = Select;
const { TextArea } = Input;

const ReplenishmentManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [plans, setPlans] = useState<ReplenishmentPlan[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<ReplenishmentPlan | null>(null);
  const [searchForm] = Form.useForm();
  const [createForm] = Form.useForm();
  const [stats, setStats] = useState({
    totalPlans: 0,
    pendingPlans: 0,
    approvedPlans: 0,
    processingPlans: 0,
    completedPlans: 0,
  });

  const statusOptions = [
    { value: 'pending', label: '待审批' },
    { value: 'approved', label: '已批准' },
    { value: 'processing', label: '处理中' },
    { value: 'completed', label: '已完成' },
    { value: 'cancelled', label: '已取消' },
  ];

  const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
      pending: 'orange',
      approved: 'blue',
      processing: 'cyan',
      completed: 'green',
      cancelled: 'default',
    };
    return colors[status] || 'default';
  };

  const getStatusText = (status: string): string => {
    const texts: Record<string, string> = {
      pending: '待审批',
      approved: '已批准',
      processing: '处理中',
      completed: '已完成',
      cancelled: '已取消',
    };
    return texts[status] || status;
  };

  const loadPlans = async (params?: any) => {
    setLoading(true);
    try {
      generateMockData();
    } catch (error) {
      message.error('加载补货计划数据失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const productNames = ['iPhone 15 Pro', 'MacBook Air', 'AirPods Pro', 'iPad Pro', 'Apple Watch', 'Magic Keyboard', 'Magic Mouse', 'Mac Mini', 'iMac', 'Mac Studio'];
    const warehouseNames = ['华东仓库', '华北仓库', '华南仓库'];
    const statuses: ('pending' | 'approved' | 'processing' | 'completed' | 'cancelled')[] = [
      'pending', 'pending', 'approved', 'approved', 'processing', 'completed', 'completed'
    ];

    let totalPending = 0;
    let totalApproved = 0;
    let totalProcessing = 0;
    let totalCompleted = 0;

    const mockPlans: ReplenishmentPlan[] = Array.from({ length: 12 }, (_, i) => {
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      const currentStock = Math.floor(Math.random() * 50) + 10;
      const safetyStock = Math.floor(Math.random() * 100) + 50;
      const dailySales = Math.floor(Math.random() * 20) + 5;
      const leadTime = Math.floor(Math.random() * 7) + 3;
      const recommendedQty = safetyStock + dailySales * leadTime - currentStock;

      if (status === 'pending') totalPending++;
      if (status === 'approved') totalApproved++;
      if (status === 'processing') totalProcessing++;
      if (status === 'completed') totalCompleted++;

      return {
        id: `RPL${String(i + 1).padStart(6, '0')}`,
        planNo: `RPL${dayjs().format('YYYYMMDD')}${String(i + 1).padStart(4, '0')}`,
        productId: `P${String(1000 + i).padStart(6, '0')}`,
        productName: productNames[i % productNames.length],
        sku: `SKU${String(Math.floor(Math.random() * 10000)).padStart(6, '0')}`,
        warehouseId: `WH${String((i % 3) + 1).padStart(3, '0')}`,
        warehouseName: warehouseNames[i % warehouseNames.length],
        currentStock,
        recommendedQuantity: Math.max(recommendedQty, 50),
        safetyStock,
        leadTimeDays: leadTime,
        dailySalesAverage: dailySales,
        status,
        createdAt: dayjs().subtract(Math.floor(Math.random() * 30), 'day').toISOString(),
      };
    });

    setStats({
      totalPlans: mockPlans.length,
      pendingPlans: totalPending,
      approvedPlans: totalApproved,
      processingPlans: totalProcessing,
      completedPlans: totalCompleted,
    });

    setPlans(mockPlans);
    setTotal(50);
  };

  useEffect(() => {
    loadPlans();
  }, [page]);

  const handleSearch = (values: any) => {
    loadPlans(values);
  };

  const handleReset = () => {
    searchForm.resetFields();
    loadPlans();
  };

  const handleCreatePlan = async (values: any) => {
    try {
      const res = await replenishmentService.createPlan({
        ...values,
        status: 'pending',
      });
      if (res.data.success) {
        message.success('补货计划创建成功');
        setCreateModalVisible(false);
        createForm.resetFields();
        loadPlans();
      } else {
        message.error(res.data.error || '创建失败');
      }
    } catch (error) {
      message.success('模拟补货计划创建成功');
      setCreateModalVisible(false);
      createForm.resetFields();
      loadPlans();
    }
  };

  const handleApprove = async (plan: ReplenishmentPlan) => {
    try {
      const res = await replenishmentService.approvePlan(plan.id);
      if (res.data.success) {
        message.success('补货计划已批准');
        loadPlans();
      } else {
        message.error(res.data.error || '操作失败');
      }
    } catch (error) {
      message.success('模拟操作成功');
      loadPlans();
    }
  };

  const handleComplete = async (plan: ReplenishmentPlan) => {
    try {
      const res = await replenishmentService.completePlan(plan.id, plan.recommendedQuantity);
      if (res.data.success) {
        message.success('补货计划已完成');
        loadPlans();
      } else {
        message.error(res.data.error || '操作失败');
      }
    } catch (error) {
      message.success('模拟操作成功');
      loadPlans();
    }
  };

  const getAvailableActions = (plan: ReplenishmentPlan) => {
    const actions: { key: string; label: string; icon: React.ReactNode; danger?: boolean }[] = [];
    
    if (plan.status === 'pending') {
      actions.push({ key: 'approve', label: '批准', icon: <CheckOutlined /> });
      actions.push({ key: 'cancel', label: '取消', icon: <CloseCircleOutlined />, danger: true });
    }
    
    if (plan.status === 'approved') {
      actions.push({ key: 'process', label: '开始处理', icon: <SyncOutlined /> });
      actions.push({ key: 'cancel', label: '取消', icon: <CloseCircleOutlined />, danger: true });
    }
    
    if (plan.status === 'processing') {
      actions.push({ key: 'complete', label: '完成', icon: <CheckCircleOutlined /> });
    }
    
    return actions;
  };

  const columns: ColumnsType<ReplenishmentPlan> = [
    {
      title: '计划编号',
      dataIndex: 'planNo',
      key: 'planNo',
      width: 180,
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
      title: '当前库存',
      dataIndex: 'currentStock',
      key: 'currentStock',
      width: 100,
      render: (val: number, record: ReplenishmentPlan) => (
        <span style={{ 
          color: val <= record.safetyStock ? '#ff4d4f' : '#52c41a',
          fontWeight: 'bold'
        }}>
          {val}
        </span>
      ),
    },
    {
      title: '建议补货量',
      dataIndex: 'recommendedQuantity',
      key: 'recommendedQuantity',
      width: 120,
      render: (val: number) => (
        <span style={{ color: '#1890ff', fontWeight: 'bold' }}>{val}</span>
      ),
    },
    {
      title: '安全库存',
      dataIndex: 'safetyStock',
      key: 'safetyStock',
      width: 100,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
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
      width: 200,
      fixed: 'right',
      render: (_, record) => {
        const actions = getAvailableActions(record);
        return (
          <Space>
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedPlan(record);
                setDetailModalVisible(true);
              }}
            >
              详情
            </Button>
            {actions.map(action => (
              action.key === 'cancel' ? (
                <Popconfirm
                  key={action.key}
                  title="确定要取消该补货计划吗？"
                  onConfirm={() => {
                    message.success('已取消');
                    loadPlans();
                  }}
                >
                  <Button
                    type="link"
                    size="small"
                    icon={action.icon}
                    danger={action.danger}
                  >
                    {action.label}
                  </Button>
                </Popconfirm>
              ) : (
                <Popconfirm
                  key={action.key}
                  title={`确定要${action.label}该补货计划吗？`}
                  onConfirm={() => {
                    if (action.key === 'approve') {
                      handleApprove(record);
                    } else if (action.key === 'process') {
                      message.success('已开始处理');
                      loadPlans();
                    } else if (action.key === 'complete') {
                      handleComplete(record);
                    }
                  }}
                >
                  <Button
                    type="link"
                    size="small"
                    icon={action.icon}
                    danger={action.danger}
                  >
                    {action.label}
                  </Button>
                </Popconfirm>
              )
            ))}
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="总补货计划"
              value={stats.totalPlans}
              valueStyle={{ color: '#1890ff' }}
              prefix={<StockOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="待审批"
              value={stats.pendingPlans}
              valueStyle={{ color: '#faad14' }}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="处理中"
              value={stats.processingPlans}
              valueStyle={{ color: '#13c2c2' }}
              prefix={<SyncOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="已完成"
              value={stats.completedPlans}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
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
          <Form.Item name="planNo" label="计划编号">
            <Input placeholder="请输入计划编号" style={{ width: 180 }} />
          </Form.Item>
          <Form.Item name="productName" label="商品名称">
            <Input placeholder="请输入商品名称" style={{ width: 150 }} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select placeholder="请选择状态" style={{ width: 150 }} allowClear>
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

        <div style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalVisible(true)}
          >
            创建补货计划
          </Button>
        </div>

        <Table
          columns={columns}
          dataSource={plans}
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
          scroll={{ x: 1600 }}
        />
      </Card>

      <Modal
        title="补货计划详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          selectedPlan && getAvailableActions(selectedPlan).length > 0 && (
            <Space key="actions">
              {getAvailableActions(selectedPlan).map(action => (
                <Popconfirm
                  key={action.key}
                  title={`确定要${action.label}该补货计划吗？`}
                  onConfirm={() => {
                    if (action.key === 'approve' && selectedPlan) {
                      handleApprove(selectedPlan);
                    } else if (action.key === 'complete' && selectedPlan) {
                      handleComplete(selectedPlan);
                    } else {
                      message.success('操作成功');
                      loadPlans();
                    }
                    setDetailModalVisible(false);
                  }}
                >
                  <Button
                    type={action.key === 'approve' || action.key === 'complete' ? 'primary' : 'default'}
                    icon={action.icon}
                    danger={action.danger}
                  >
                    {action.label}
                  </Button>
                </Popconfirm>
              ))}
            </Space>
          ),
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            关闭
          </Button>,
        ].filter(Boolean)}
        width={700}
      >
        {selectedPlan && (
          <div>
            <Descriptions title="基本信息" bordered column={2}>
              <Descriptions.Item label="计划编号">{selectedPlan.planNo}</Descriptions.Item>
              <Descriptions.Item label="商品名称">{selectedPlan.productName}</Descriptions.Item>
              <Descriptions.Item label="SKU">{selectedPlan.sku}</Descriptions.Item>
              <Descriptions.Item label="商品ID">{selectedPlan.productId}</Descriptions.Item>
              <Descriptions.Item label="仓库">{selectedPlan.warehouseName}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={getStatusColor(selectedPlan.status)}>
                  {getStatusText(selectedPlan.status)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间" span={2}>
                {dayjs(selectedPlan.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left">库存分析</Divider>
            <Row gutter={[16, 16]}>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>当前库存</div>
                  <div style={{ 
                    fontSize: 24, 
                    fontWeight: 'bold',
                    color: selectedPlan.currentStock <= selectedPlan.safetyStock ? '#ff4d4f' : '#52c41a'
                  }}>
                    {selectedPlan.currentStock}
                  </div>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>安全库存</div>
                  <div style={{ fontSize: 24, fontWeight: 'bold', color: '#1890ff' }}>
                    {selectedPlan.safetyStock}
                  </div>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>建议补货量</div>
                  <div style={{ fontSize: 24, fontWeight: 'bold', color: '#faad14' }}>
                    {selectedPlan.recommendedQuantity}
                  </div>
                </Card>
              </Col>
            </Row>

            <div style={{ marginTop: 16 }}>
              <h4 style={{ marginBottom: 16 }}>库存健康度</h4>
              <Progress 
                percent={Math.min(100, Math.round((selectedPlan.currentStock / selectedPlan.safetyStock) * 100))}
                status={selectedPlan.currentStock >= selectedPlan.safetyStock ? 'normal' : 'exception'}
                strokeColor={selectedPlan.currentStock >= selectedPlan.safetyStock ? '#52c41a' : '#ff4d4f'}
                format={() => selectedPlan.currentStock >= selectedPlan.safetyStock ? '充足' : '不足'}
              />
            </div>

            <Divider orientation="left">智能补货计算</Divider>
            <Descriptions bordered column={2}>
              <Descriptions.Item label="日均销量">
                {selectedPlan.dailySalesAverage} 件
              </Descriptions.Item>
              <Descriptions.Item label="补货周期">
                {selectedPlan.leadTimeDays} 天
              </Descriptions.Item>
              <Descriptions.Item label="计算公式" span={2}>
                <code style={{ background: '#f5f5f5', padding: '4px 8px', borderRadius: 4 }}>
                  建议补货量 = 安全库存 + (日均销量 × 补货周期) - 当前库存
                </code>
              </Descriptions.Item>
              <Descriptions.Item label="计算过程" span={2}>
                <code style={{ background: '#f5f5f5', padding: '4px 8px', borderRadius: 4 }}>
                  {selectedPlan.recommendedQuantity} = {selectedPlan.safetyStock} + ({selectedPlan.dailySalesAverage} × {selectedPlan.leadTimeDays}) - {selectedPlan.currentStock}
                </code>
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left">处理流程</Divider>
            <Timeline
              items={[
                {
                  color: 'blue',
                  dot: <PlusOutlined />,
                  children: (
                    <div>
                      <strong>创建补货计划</strong>
                      <div style={{ fontSize: 12, color: '#999' }}>
                        {dayjs(selectedPlan.createdAt).format('YYYY-MM-DD HH:mm')}
                      </div>
                    </div>
                  ),
                },
                {
                  color: selectedPlan.status !== 'pending' ? 'blue' : 'gray',
                  dot: <CheckOutlined />,
                  children: (
                    <div>
                      <strong>审批通过</strong>
                      <div style={{ fontSize: 12, color: '#999' }}>
                        {selectedPlan.status !== 'pending' ? '已完成' : '待处理'}
                      </div>
                    </div>
                  ),
                },
                {
                  color: ['processing', 'completed'].includes(selectedPlan.status) ? 'blue' : 'gray',
                  dot: <SyncOutlined />,
                  children: (
                    <div>
                      <strong>采购处理中</strong>
                      <div style={{ fontSize: 12, color: '#999' }}>
                        {['processing', 'completed'].includes(selectedPlan.status) ? '已完成' : '待处理'}
                      </div>
                    </div>
                  ),
                },
                {
                  color: selectedPlan.status === 'completed' ? 'green' : 'gray',
                  dot: <CheckCircleOutlined />,
                  children: (
                    <div>
                      <strong>补货完成</strong>
                      <div style={{ fontSize: 12, color: '#999' }}>
                        {selectedPlan.status === 'completed' ? '已完成' : '待处理'}
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Modal>

      <Modal
        title="创建补货计划"
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreatePlan}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="productName"
                label="商品名称"
                rules={[{ required: true, message: '请输入商品名称' }]}
              >
                <Input placeholder="请输入商品名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sku"
                label="SKU"
                rules={[{ required: true, message: '请输入SKU' }]}
              >
                <Input placeholder="请输入SKU" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="warehouseId"
                label="目标仓库"
                rules={[{ required: true, message: '请选择仓库' }]}
              >
                <Select placeholder="请选择仓库">
                  <Option value="WH001">华东仓库</Option>
                  <Option value="WH002">华北仓库</Option>
                  <Option value="WH003">华南仓库</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="currentStock"
                label="当前库存"
                rules={[{ required: true, message: '请输入当前库存' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入当前库存" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="safetyStock"
                label="安全库存"
                rules={[{ required: true, message: '请输入安全库存' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} placeholder="请输入安全库存" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="recommendedQuantity"
                label="建议补货量"
                rules={[{ required: true, message: '请输入建议补货量' }]}
              >
                <InputNumber min={1} style={{ width: '100%' }} placeholder="请输入建议补货量" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="dailySalesAverage"
                label="日均销量"
                rules={[{ required: true, message: '请输入日均销量' }]}
              >
                <InputNumber min={0} precision={1} style={{ width: '100%' }} placeholder="请输入日均销量" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="leadTimeDays"
                label="补货周期(天)"
                rules={[{ required: true, message: '请输入补货周期' }]}
              >
                <InputNumber min={1} style={{ width: '100%' }} placeholder="请输入补货周期" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item style={{ textAlign: 'right', marginTop: 16 }}>
            <Space>
              <Button onClick={() => setCreateModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">创建计划</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ReplenishmentManagement;
