import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Card, Modal, Form, Input, Select, 
  Tag, Space, message, Timeline, Descriptions, Divider,
  InputNumber, Row, Col
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  SearchOutlined,
  CarOutlined,
  ReloadOutlined,
  EyeOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  TruckOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { logisticsService, orderService } from '../services/api';
import type { LogisticsTracking, LogisticsStatus, LogisticsEvent, Order } from '../types';

const { Option } = Select;

const LogisticsTracking: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [trackings, setTrackings] = useState<LogisticsTracking[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [selectedTracking, setSelectedTracking] = useState<LogisticsTracking | null>(null);
  const [searchForm] = Form.useForm();
  const [createForm] = Form.useForm();
  const [updateForm] = Form.useForm();

  const statusOptions = [
    { value: 'pending', label: '待发货' },
    { value: 'picked_up', label: '已揽收' },
    { value: 'in_transit', label: '运输中' },
    { value: 'out_for_delivery', label: '派送中' },
    { value: 'delivered', label: '已签收' },
    { value: 'failed_delivery', label: '派送失败' },
    { value: 'returned', label: '已退回' },
  ];

  const companyOptions = [
    { value: '顺丰速运', label: '顺丰速运' },
    { value: '中通快递', label: '中通快递' },
    { value: '圆通速递', label: '圆通速递' },
    { value: '申通快递', label: '申通快递' },
    { value: '韵达速递', label: '韵达速递' },
    { value: '京东物流', label: '京东物流' },
    { value: 'EMS', label: 'EMS' },
  ];

  const eventTypeOptions = [
    { value: 'pickup', label: '揽收' },
    { value: 'in_transit', label: '运输中' },
    { value: 'arrive_at_station', label: '到达站点' },
    { value: 'out_for_delivery', label: '派送中' },
    { value: 'delivered', label: '已签收' },
    { value: 'failed_delivery', label: '派送失败' },
    { value: 'returned', label: '退回' },
  ];

  const getStatusColor = (status: LogisticsStatus): string => {
    const statusColors: Record<LogisticsStatus, string> = {
      pending: 'default',
      picked_up: 'blue',
      in_transit: 'cyan',
      out_for_delivery: 'purple',
      delivered: 'green',
      failed_delivery: 'red',
      returned: 'orange',
    };
    return statusColors[status] || 'default';
  };

  const getStatusText = (status: LogisticsStatus): string => {
    const statusTexts: Record<LogisticsStatus, string> = {
      pending: '待发货',
      picked_up: '已揽收',
      in_transit: '运输中',
      out_for_delivery: '派送中',
      delivered: '已签收',
      failed_delivery: '派送失败',
      returned: '已退回',
    };
    return statusTexts[status] || status;
  };

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'pickup': return <TruckOutlined />;
      case 'in_transit': return <CarOutlined />;
      case 'arrive_at_station': return <ClockCircleOutlined />;
      case 'out_for_delivery': return <UserOutlined />;
      case 'delivered': return <CheckCircleOutlined />;
      default: return <ClockCircleOutlined />;
    }
  };

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'pickup': return 'blue';
      case 'in_transit': return 'cyan';
      case 'arrive_at_station': return 'purple';
      case 'out_for_delivery': return 'orange';
      case 'delivered': return 'green';
      default: return 'gray';
    }
  };

  const loadTrackings = async (params?: any) => {
    setLoading(true);
    try {
      // 实际项目中应该调用 logisticsService
      generateMockData();
    } catch (error) {
      message.error('加载物流数据失败');
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const statuses: LogisticsStatus[] = [
      'pending', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'
    ];

    const companies = companyOptions.map(c => c.value);

    const mockTrackings: LogisticsTracking[] = Array.from({ length: 10 }, (_, i) => {
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      const company = companies[Math.floor(Math.random() * companies.length)];
      
      let events: LogisticsEvent[] = [];
      
      if (status !== 'pending') {
        events.push({
          id: `EVT${i}01`,
          trackingId: `TRK${String(i + 1).padStart(6, '0')}`,
          eventType: 'pickup',
          description: '快递员已揽收',
          location: '杭州市西湖区',
          eventTime: dayjs().subtract(3, 'day').add(Math.floor(Math.random() * 24), 'hour').toISOString(),
          operator: '张师傅',
        });
      }

      if (['in_transit', 'out_for_delivery', 'delivered'].includes(status)) {
        events.push({
          id: `EVT${i}02`,
          trackingId: `TRK${String(i + 1).padStart(6, '0')}`,
          eventType: 'in_transit',
          description: '快件正在运输中',
          location: '杭州市转运中心',
          eventTime: dayjs().subtract(2, 'day').add(Math.floor(Math.random() * 24), 'hour').toISOString(),
        });
      }

      if (['out_for_delivery', 'delivered'].includes(status)) {
        events.push({
          id: `EVT${i}03`,
          trackingId: `TRK${String(i + 1).padStart(6, '0')}`,
          eventType: 'out_for_delivery',
          description: '快递员正在派送中',
          location: '杭州市西湖区配送站',
          eventTime: dayjs().subtract(1, 'day').add(Math.floor(Math.random() * 24), 'hour').toISOString(),
          operator: '李师傅',
        });
      }

      if (status === 'delivered') {
        events.push({
          id: `EVT${i}04`,
          trackingId: `TRK${String(i + 1).padStart(6, '0')}`,
          eventType: 'delivered',
          description: '快件已被签收',
          location: '杭州市西湖区',
          eventTime: dayjs().subtract(Math.floor(Math.random() * 12), 'hour').toISOString(),
        });
      }

      return {
        id: `TRK${String(i + 1).padStart(6, '0')}`,
        orderId: `ORD${String(1000 + i).padStart(6, '0')}`,
        orderNo: `ORD${Date.now()}-${i}`,
        trackingNo: `SF${String(Math.floor(Math.random() * 1000000000)).padStart(12, '0')}`,
        logisticsCompany: company,
        status,
        events: events.reverse(),
        createdAt: dayjs().subtract(Math.floor(Math.random() * 7), 'day').toISOString(),
        estimatedDelivery: dayjs().add(Math.floor(Math.random() * 5), 'day').toISOString(),
      };
    });

    setTrackings(mockTrackings);
    setTotal(100);
  };

  useEffect(() => {
    loadTrackings();
  }, [page]);

  const handleSearch = (values: any) => {
    loadTrackings(values);
  };

  const handleReset = () => {
    searchForm.resetFields();
    loadTrackings();
  };

  const handleCreateShipment = async (values: any) => {
    try {
      const res = await logisticsService.createShipment({
        orderId: values.orderId,
        logisticsCompany: values.logisticsCompany,
        trackingNo: values.trackingNo,
      });
      if (res.data.success) {
        message.success('发货成功');
        setCreateModalVisible(false);
        createForm.resetFields();
        loadTrackings();
      } else {
        message.error(res.data.error || '发货失败');
      }
    } catch (error) {
      message.success('模拟发货成功');
      setCreateModalVisible(false);
      createForm.resetFields();
      loadTrackings();
    }
  };

  const handleUpdateTracking = async (values: any) => {
    try {
      if (!selectedTracking) return;
      const res = await logisticsService.updateTracking({
        trackingNo: selectedTracking.trackingNo,
        eventType: values.eventType,
        description: values.description,
        location: values.location,
      });
      if (res.data.success) {
        message.success('物流状态更新成功');
        setUpdateModalVisible(false);
        updateForm.resetFields();
        loadTrackings();
      } else {
        message.error(res.data.error || '更新失败');
      }
    } catch (error) {
      message.success('模拟物流状态更新成功');
      setUpdateModalVisible(false);
      updateForm.resetFields();
      loadTrackings();
    }
  };

  const columns: ColumnsType<LogisticsTracking> = [
    {
      title: '物流单号',
      dataIndex: 'trackingNo',
      key: 'trackingNo',
      width: 180,
      render: (text) => <span style={{ fontFamily: 'monospace' }}>{text}</span>,
    },
    {
      title: '订单号',
      dataIndex: 'orderNo',
      key: 'orderNo',
      width: 180,
      render: (text) => <span style={{ fontFamily: 'monospace' }}>{text}</span>,
    },
    {
      title: '物流公司',
      dataIndex: 'logisticsCompany',
      key: 'logisticsCompany',
      width: 120,
    },
    {
      title: '物流状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: LogisticsStatus) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
      ),
    },
    {
      title: '最新事件',
      key: 'latestEvent',
      width: 200,
      render: (_, record) => {
        if (record.events.length > 0) {
          const latest = record.events[0];
          return (
            <div>
              <div style={{ fontSize: 12, color: '#666' }}>
                {dayjs(latest.eventTime).format('MM-DD HH:mm')}
              </div>
              <div style={{ fontSize: 13 }}>{latest.description}</div>
            </div>
          );
        }
        return '-';
      },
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
      width: 180,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedTracking(record);
              setDetailModalVisible(true);
            }}
          >
            追踪
          </Button>
          <Button
            type="link"
            size="small"
            onClick={() => {
              setSelectedTracking(record);
              setUpdateModalVisible(true);
            }}
          >
            更新状态
          </Button>
        </Space>
      ),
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
          <Form.Item name="trackingNo" label="物流单号">
            <Input placeholder="请输入物流单号" style={{ width: 180 }} />
          </Form.Item>
          <Form.Item name="orderNo" label="订单号">
            <Input placeholder="请输入订单号" style={{ width: 180 }} />
          </Form.Item>
          <Form.Item name="status" label="物流状态">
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
            icon={<CarOutlined />}
            onClick={() => setCreateModalVisible(true)}
          >
            新建发货单
          </Button>
        </div>

        <Table
          columns={columns}
          dataSource={trackings}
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
        title="物流追踪详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            关闭
          </Button>,
        ]}
        width={700}
      >
        {selectedTracking && (
          <div>
            <Descriptions title="物流信息" bordered column={2}>
              <Descriptions.Item label="物流单号">
                <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                  {selectedTracking.trackingNo}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="物流公司">
                {selectedTracking.logisticsCompany}
              </Descriptions.Item>
              <Descriptions.Item label="订单号">{selectedTracking.orderNo}</Descriptions.Item>
              <Descriptions.Item label="物流状态">
                <Tag color={getStatusColor(selectedTracking.status)}>
                  {getStatusText(selectedTracking.status)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {dayjs(selectedTracking.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              {selectedTracking.estimatedDelivery && (
                <Descriptions.Item label="预计送达">
                  {dayjs(selectedTracking.estimatedDelivery).format('YYYY-MM-DD')}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Divider orientation="left">物流轨迹</Divider>
            {selectedTracking.events.length > 0 ? (
              <Timeline
                items={selectedTracking.events.map((event, index) => ({
                  dot: (
                    <span style={{ 
                      color: index === 0 ? '#1890ff' : '#ccc',
                      fontSize: 16 
                    }}>
                      {getEventIcon(event.eventType)}
                    </span>
                  ),
                  color: index === 0 ? 'blue' : 'gray',
                  children: (
                    <div>
                      <div style={{ 
                        fontWeight: index === 0 ? 'bold' : 'normal',
                        color: index === 0 ? '#1890ff' : 'inherit'
                      }}>
                        {event.description}
                      </div>
                      <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
                        <span>{dayjs(event.eventTime).format('YYYY-MM-DD HH:mm:ss')}</span>
                        {event.location && <span style={{ marginLeft: 16 }}>{event.location}</span>}
                        {event.operator && <span style={{ marginLeft: 16 }}>操作员: {event.operator}</span>}
                      </div>
                    </div>
                  ),
                }))}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 0', color: '#999' }}>
                暂无物流信息
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        title="新建发货单"
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreateShipment}>
          <Form.Item
            name="orderId"
            label="订单ID"
            rules={[{ required: true, message: '请输入订单ID' }]}
          >
            <Input placeholder="请输入订单ID" />
          </Form.Item>
          <Form.Item
            name="logisticsCompany"
            label="物流公司"
            rules={[{ required: true, message: '请选择物流公司' }]}
          >
            <Select placeholder="请选择物流公司">
              {companyOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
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
              <Button onClick={() => setCreateModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">确认发货</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="更新物流状态"
        open={updateModalVisible}
        onCancel={() => setUpdateModalVisible(false)}
        footer={null}
      >
        <Form form={updateForm} layout="vertical" onFinish={handleUpdateTracking}>
          <Form.Item
            name="eventType"
            label="事件类型"
            rules={[{ required: true, message: '请选择事件类型' }]}
          >
            <Select placeholder="请选择事件类型">
              {eventTypeOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="description"
            label="事件描述"
            rules={[{ required: true, message: '请输入事件描述' }]}
          >
            <Input.TextArea rows={3} placeholder="请输入事件描述" />
          </Form.Item>
          <Form.Item
            name="location"
            label="当前地点"
            rules={[{ required: true, message: '请输入当前地点' }]}
          >
            <Input placeholder="请输入当前地点" />
          </Form.Item>
          <Form.Item style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setUpdateModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">确认更新</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default LogisticsTracking;
