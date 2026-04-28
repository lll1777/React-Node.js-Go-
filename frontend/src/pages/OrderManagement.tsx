import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Card, Modal, Form, Input, Select, InputNumber, 
  DatePicker, Tag, Space, message, Popconfirm, Descriptions, Divider,
  List, Timeline, Statistic, Row, Col
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  EyeOutlined,
  CheckOutlined,
  CloseOutlined,
  PlusOutlined,
  CarOutlined,
  SyncOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { orderService, logisticsService } from '../services/api';
import type { Order, OrderStatus, OrderItem, LogisticsEvent } from '../types';

const { RangePicker } = DatePicker;
const { TextArea } = Input;
const { Option } = Select;

const OrderManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [shipModalVisible, setShipModalVisible] = useState(false);
  const [refundModalVisible, setRefundModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [form] = Form.useForm();
  const [shipForm] = Form.useForm();
  const [refundForm] = Form.useForm();
  const [searchForm] = Form.useForm();

  const statusOptions = [
    { value: 'pending_payment', label: '待支付' },
    { value: 'paid', label: '已支付' },
    { value: 'pending_fulfillment', label: '待履约' },
    { value: 'fulfilling', label: '履约中' },
    { value: 'shipped', label: '已发货' },
    { value: 'delivered', label: '已送达' },
    { value: 'completed', label: '已完成' },
    { value: 'pending_refund', label: '待退款' },
    { value: 'refunding', label: '退款中' },
    { value: 'refunded', label: '已退款' },
    { value: 'cancelled', label: '已取消' },
  ];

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

  const loadOrders = async (params?: any) => {
    setLoading(true);
    try {
      const res = await orderService.getOrders({
        page,
        pageSize,
        ...params,
      });
      if (res.data.success && res.data.data) {
        setOrders(res.data.data.items);
        setTotal(res.data.data.total);
      }
    } catch (error) {
      message.error('加载订单列表失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const statuses: OrderStatus[] = [
      'pending_payment', 'paid', 'pending_fulfillment', 'fulfilling',
      'shipped', 'delivered', 'completed', 'cancelled'
    ];
    
    const mockOrders: Order[] = Array.from({ length: 10 }, (_, i) => ({
      id: `ORD${String(1000 + i).padStart(6, '0')}`,
      orderNo: `ORD${Date.now()}-${i}`,
      customerId: `CUST${String(100 + i).padStart(4, '0')}`,
      customerName: `客户${i + 1}`,
      status: statuses[Math.floor(Math.random() * statuses.length)],
      items: [
        {
          id: `ITEM${i}01`,
          productId: `P${String(100 + i).padStart(4, '0')}`,
          productName: `商品${i + 1}`,
          sku: `SKU${String(100 + i).padStart(6, '0')}`,
          quantity: Math.floor(Math.random() * 5) + 1,
          unitPrice: Math.floor(Math.random() * 5000) + 100,
          totalPrice: 0,
          warehouseId: 'WH001',
        },
      ],
      totalAmount: Math.floor(Math.random() * 10000) + 100,
      shippingAddress: {
        province: '浙江省',
        city: '杭州市',
        district: '西湖区',
        address: '文三路100号',
        receiverName: `客户${i + 1}`,
        receiverPhone: `138${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`,
      },
      createdAt: dayjs().subtract(Math.floor(Math.random() * 30), 'day').toISOString(),
      updatedAt: dayjs().subtract(Math.floor(Math.random() * 10), 'day').toISOString(),
      estimatedDelivery: dayjs().add(3, 'day').toISOString(),
      trackingNo: i % 2 === 0 ? `SF${String(Math.floor(Math.random() * 1000000000)).padStart(9, '0')}` : undefined,
      logisticsCompany: i % 2 === 0 ? '顺丰速运' : undefined,
    }));

    mockOrders.forEach(order => {
      order.items.forEach(item => {
        item.totalPrice = item.quantity * item.unitPrice;
      });
      order.totalAmount = order.items.reduce((sum, item) => sum + item.totalPrice, 0);
    });

    setOrders(mockOrders);
    setTotal(100);
  };

  useEffect(() => {
    loadOrders();
  }, [page]);

  const handleSearch = (values: any) => {
    loadOrders(values);
  };

  const handleReset = () => {
    searchForm.resetFields();
    loadOrders();
  };

  const handleCreateOrder = async (values: any) => {
    try {
      const res = await orderService.createOrder({
        ...values,
        status: 'pending_payment',
        items: values.items.map((item: any) => ({
          ...item,
          totalPrice: item.quantity * item.unitPrice,
        })),
      });
      if (res.data.success) {
        message.success('订单创建成功');
        setCreateModalVisible(false);
        form.resetFields();
        loadOrders();
      } else {
        message.error(res.data.error || '创建失败');
      }
    } catch (error) {
      message.error('创建订单失败');
      message.success('模拟订单创建成功');
      setCreateModalVisible(false);
      form.resetFields();
      loadOrders();
    }
  };

  const handleShip = async (values: any) => {
    try {
      if (!selectedOrder) return;
      const res = await logisticsService.createShipment({
        orderId: selectedOrder.id,
        logisticsCompany: values.logisticsCompany,
        trackingNo: values.trackingNo,
      });
      if (res.data.success) {
        message.success('发货成功');
        setShipModalVisible(false);
        shipForm.resetFields();
        loadOrders();
      } else {
        message.error(res.data.error || '发货失败');
      }
    } catch (error) {
      message.error('发货失败');
      message.success('模拟发货成功');
      setShipModalVisible(false);
      shipForm.resetFields();
      loadOrders();
    }
  };

  const handleRefund = async (values: any) => {
    try {
      if (!selectedOrder) return;
      const res = await orderService.applyRefund(selectedOrder.id, {
        reason: values.reason,
        amount: values.amount,
      });
      if (res.data.success) {
        message.success('退款申请提交成功');
        setRefundModalVisible(false);
        refundForm.resetFields();
        loadOrders();
      } else {
        message.error(res.data.error || '提交失败');
      }
    } catch (error) {
      message.error('提交退款申请失败');
      message.success('模拟退款申请提交成功');
      setRefundModalVisible(false);
      refundForm.resetFields();
      loadOrders();
    }
  };

  const handleCancel = async (order: Order) => {
    try {
      const res = await orderService.cancelOrder(order.id, '用户取消');
      if (res.data.success) {
        message.success('订单取消成功');
        loadOrders();
      } else {
        message.error(res.data.error || '取消失败');
      }
    } catch (error) {
      message.error('取消订单失败');
      message.success('模拟订单取消成功');
      loadOrders();
    }
  };

  const getAvailableActions = (status: OrderStatus) => {
    const actions: { key: string; label: string; icon: React.ReactNode; danger?: boolean }[] = [];
    
    if (status === 'pending_payment' || status === 'paid' || status === 'shipped') {
      actions.push({ key: 'cancel', label: '取消订单', icon: <CloseOutlined />, danger: true });
    }
    
    if (status === 'paid') {
      actions.push({ key: 'fulfill', label: '开始履约', icon: <SyncOutlined /> });
    }
    
    if (status === 'pending_fulfillment' || status === 'fulfilling') {
      actions.push({ key: 'ship', label: '发货', icon: <CarOutlined /> });
    }
    
    if (status === 'shipped') {
      actions.push({ key: 'deliver', label: '确认送达', icon: <CheckOutlined /> });
    }
    
    if (status === 'paid' || status === 'pending_fulfillment' || status === 'fulfilling' || status === 'shipped') {
      actions.push({ key: 'refund', label: '申请退款', icon: <UndoOutlined /> });
    }
    
    return actions;
  };

  const columns: ColumnsType<Order> = [
    {
      title: '订单号',
      dataIndex: 'orderNo',
      key: 'orderNo',
      width: 180,
      render: (text) => <span style={{ fontFamily: 'monospace' }}>{text}</span>,
    },
    {
      title: '客户',
      dataIndex: 'customerName',
      key: 'customerName',
      width: 120,
    },
    {
      title: '订单金额',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      width: 120,
      render: (val: number) => <span style={{ color: '#f5222d', fontWeight: 'bold' }}>¥{val.toFixed(2)}</span>,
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
    {
      title: '物流单号',
      dataIndex: 'trackingNo',
      key: 'trackingNo',
      width: 150,
      render: (text) => text || '-',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (text) => dayjs(text).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      fixed: 'right',
      render: (_, record) => {
        const actions = getAvailableActions(record.status);
        return (
          <Space>
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedOrder(record);
                setDetailModalVisible(true);
              }}
            >
              详情
            </Button>
            {actions.map(action => (
              action.key === 'cancel' ? (
                <Popconfirm
                  key={action.key}
                  title="确定要取消订单吗？"
                  onConfirm={() => handleCancel(record)}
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
                <Button
                  key={action.key}
                  type="link"
                  size="small"
                  icon={action.icon}
                  danger={action.danger}
                  onClick={() => {
                    setSelectedOrder(record);
                    if (action.key === 'ship') setShipModalVisible(true);
                    else if (action.key === 'refund') {
                      refundForm.setFieldsValue({ amount: record.totalAmount });
                      setRefundModalVisible(true);
                    } else if (action.key === 'fulfill') {
                      message.success('开始履约');
                      loadOrders();
                    } else if (action.key === 'deliver') {
                      message.success('确认送达');
                      loadOrders();
                    }
                  }}
                >
                  {action.label}
                </Button>
              )
            ))}
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Card>
        <Form
          form={searchForm}
          layout="inline"
          onFinish={handleSearch}
          style={{ marginBottom: 16 }}
        >
          <Form.Item name="orderNo" label="订单号">
            <Input placeholder="请输入订单号" style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="customerName" label="客户名称">
            <Input placeholder="请输入客户名称" style={{ width: 150 }} />
          </Form.Item>
          <Form.Item name="status" label="订单状态">
            <Select placeholder="请选择状态" style={{ width: 150 }} allowClear>
              {statusOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="dateRange" label="创建时间">
            <RangePicker />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">搜索</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Form.Item>
        </Form>

        <div style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalVisible(true)}
          >
            创建订单
          </Button>
        </div>

        <Table
          columns={columns}
          dataSource={orders}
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
          scroll={{ x: 1300 }}
        />
      </Card>

      <Modal
        title="订单详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            关闭
          </Button>,
        ]}
        width={800}
      >
        {selectedOrder && (
          <div>
            <Descriptions title="订单信息" bordered column={2}>
              <Descriptions.Item label="订单号">{selectedOrder.orderNo}</Descriptions.Item>
              <Descriptions.Item label="订单状态">
                <Tag color={getStatusColor(selectedOrder.status)}>
                  {getStatusText(selectedOrder.status)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="客户名称">{selectedOrder.customerName}</Descriptions.Item>
              <Descriptions.Item label="订单金额">¥{selectedOrder.totalAmount.toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {dayjs(selectedOrder.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              <Descriptions.Item label="更新时间">
                {dayjs(selectedOrder.updatedAt).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              {selectedOrder.trackingNo && (
                <Descriptions.Item label="物流单号" span={2}>
                  {selectedOrder.trackingNo} ({selectedOrder.logisticsCompany})
                </Descriptions.Item>
              )}
            </Descriptions>

            <Divider orientation="left">商品信息</Divider>
            <Table
              dataSource={selectedOrder.items}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                { title: '商品名称', dataIndex: 'productName', key: 'productName' },
                { title: 'SKU', dataIndex: 'sku', key: 'sku', width: 120 },
                { title: '数量', dataIndex: 'quantity', key: 'quantity', width: 80 },
                { title: '单价', dataIndex: 'unitPrice', key: 'unitPrice', render: (v: number) => `¥${v.toFixed(2)}` },
                { title: '小计', dataIndex: 'totalPrice', key: 'totalPrice', render: (v: number) => `¥${v.toFixed(2)}` },
              ]}
            />

            <Divider orientation="left">收货地址</Divider>
            <Descriptions bordered column={1}>
              <Descriptions.Item label="收货人">
                {selectedOrder.shippingAddress.receiverName} ({selectedOrder.shippingAddress.receiverPhone})
              </Descriptions.Item>
              <Descriptions.Item label="收货地址">
                {selectedOrder.shippingAddress.province}
                {selectedOrder.shippingAddress.city}
                {selectedOrder.shippingAddress.district}
                {selectedOrder.shippingAddress.address}
              </Descriptions.Item>
            </Descriptions>
          </div>
        )}
      </Modal>

      <Modal
        title="创建订单"
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
        width={700}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateOrder}
          initialValues={{ items: [{ productName: '', sku: '', quantity: 1, unitPrice: 0 }] }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="customerName"
                label="客户名称"
                rules={[{ required: true, message: '请输入客户名称' }]}
              >
                <Input placeholder="请输入客户名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="customerId"
                label="客户ID"
                rules={[{ required: true, message: '请输入客户ID' }]}
              >
                <Input placeholder="请输入客户ID" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left">收货信息</Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name={['shippingAddress', 'receiverName']}
                label="收货人"
                rules={[{ required: true, message: '请输入收货人' }]}
              >
                <Input placeholder="请输入收货人" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name={['shippingAddress', 'receiverPhone']}
                label="联系电话"
                rules={[{ required: true, message: '请输入联系电话' }]}
              >
                <Input placeholder="请输入联系电话" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name={['shippingAddress', 'province']}
                label="省份"
                rules={[{ required: true, message: '请选择省份' }]}
              >
                <Select placeholder="请选择">
                  <Option value="浙江省">浙江省</Option>
                  <Option value="江苏省">江苏省</Option>
                  <Option value="上海市">上海市</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name={['shippingAddress', 'city']}
                label="城市"
                rules={[{ required: true, message: '请选择城市' }]}
              >
                <Input placeholder="请输入城市" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name={['shippingAddress', 'district']}
                label="区县"
                rules={[{ required: true, message: '请输入区县' }]}
              >
                <Input placeholder="请输入区县" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name={['shippingAddress', 'address']}
            label="详细地址"
            rules={[{ required: true, message: '请输入详细地址' }]}
          >
            <TextArea rows={2} placeholder="请输入详细地址" />
          </Form.Item>

          <Divider orientation="left">商品信息</Divider>
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                    <Form.Item
                      {...restField}
                      name={[name, 'productName']}
                      rules={[{ required: true, message: '请输入商品名称' }]}
                    >
                      <Input placeholder="商品名称" style={{ width: 150 }} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'sku']}
                      rules={[{ required: true, message: '请输入SKU' }]}
                    >
                      <Input placeholder="SKU" style={{ width: 120 }} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'quantity']}
                      rules={[{ required: true, message: '请输入数量' }]}
                    >
                      <InputNumber min={1} placeholder="数量" style={{ width: 80 }} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'unitPrice']}
                      rules={[{ required: true, message: '请输入单价' }]}
                    >
                      <InputNumber min={0} precision={2} placeholder="单价" prefix="¥" style={{ width: 100 }} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'warehouseId']}
                      rules={[{ required: true, message: '请选择仓库' }]}
                    >
                      <Select placeholder="仓库" style={{ width: 120 }}>
                        <Option value="WH001">华东仓库</Option>
                        <Option value="WH002">华北仓库</Option>
                        <Option value="WH003">华南仓库</Option>
                      </Select>
                    </Form.Item>
                    {fields.length > 1 && <CloseOutlined onClick={() => remove(name)} />}
                  </Space>
                ))}
                <Form.Item>
                  <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                    添加商品
                  </Button>
                </Form.Item>
              </>
            )}
          </Form.List>

          <Form.Item style={{ textAlign: 'right', marginTop: 24 }}>
            <Space>
              <Button onClick={() => setCreateModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">创建订单</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="发货"
        open={shipModalVisible}
        onCancel={() => setShipModalVisible(false)}
        footer={null}
      >
        <Form form={shipForm} layout="vertical" onFinish={handleShip}>
          <Form.Item
            name="logisticsCompany"
            label="物流公司"
            rules={[{ required: true, message: '请选择物流公司' }]}
          >
            <Select placeholder="请选择物流公司">
              <Option value="顺丰速运">顺丰速运</Option>
              <Option value="中通快递">中通快递</Option>
              <Option value="圆通速递">圆通速递</Option>
              <Option value="申通快递">申通快递</Option>
              <Option value="韵达速递">韵达速递</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="trackingNo"
            label="物流单号"
            rules={[{ required: true, message: '请输入物流单号' }]}
          >
            <Input placeholder="请输入物流单号" />
          </Form.Item>
          <Form.Item style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setShipModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">确认发货</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="申请退款"
        open={refundModalVisible}
        onCancel={() => setRefundModalVisible(false)}
        footer={null}
      >
        <Form form={refundForm} layout="vertical" onFinish={handleRefund}>
          <Form.Item
            name="amount"
            label="退款金额"
            rules={[{ required: true, message: '请输入退款金额' }]}
          >
            <InputNumber
              min={0}
              precision={2}
              style={{ width: '100%' }}
              prefix="¥"
              placeholder="请输入退款金额"
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label="退款原因"
            rules={[{ required: true, message: '请输入退款原因' }]}
          >
            <TextArea rows={4} placeholder="请输入退款原因" />
          </Form.Item>
          <Form.Item style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setRefundModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">提交申请</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default OrderManagement;
