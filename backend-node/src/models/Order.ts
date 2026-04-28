import { Entity, Column, PrimaryGeneratedColumn, OneToMany, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import type { OrderStatus, ShippingAddress, OrderItem, OrderStatusTransition } from '../types';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true, type: 'varchar', length: 50 })
  orderNo!: string;

  @Column({ type: 'varchar', length: 50 })
  customerId!: string;

  @Column({ type: 'varchar', length: 100 })
  customerName!: string;

  @Column({ type: 'varchar', length: 30 })
  status!: OrderStatus;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  totalAmount!: number;

  @Column({ type: 'json' })
  shippingAddress!: ShippingAddress;

  @Column({ type: 'timestamp', nullable: true })
  estimatedDelivery?: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  trackingNo?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  logisticsCompany?: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  refundAmount?: number;

  @Column({ type: 'text', nullable: true })
  refundReason?: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;

  @OneToMany(() => OrderItemModel, (item) => item.order, { cascade: true })
  items!: OrderItemModel[];

  @Column({ type: 'json', default: '[]' })
  transitionHistory!: OrderStatusTransition[];
}

@Entity('order_items')
export class OrderItemModel {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @Column({ type: 'uuid' })
  productId!: string;

  @Column({ type: 'varchar', length: 200 })
  productName!: string;

  @Column({ type: 'varchar', length: 50 })
  sku!: string;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  unitPrice!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  totalPrice!: number;

  @Column({ type: 'uuid' })
  warehouseId!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  lockId?: string;

  @Column({ type: 'timestamp' })
  createdAt!: Date;

  @Column({ type: 'timestamp' })
  updatedAt!: Date;

  order?: Order;
}

@Entity('logistics_tracking')
export class LogisticsTrackingModel {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @Column({ type: 'varchar', length: 50 })
  orderNo!: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  trackingNo!: string;

  @Column({ type: 'varchar', length: 50 })
  logisticsCompany!: string;

  @Column({ type: 'varchar', length: 30 })
  status!: string;

  @Column({ type: 'timestamp', nullable: true })
  estimatedDelivery?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}

@Entity('logistics_events')
export class LogisticsEventModel {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  trackingId!: string;

  @Column({ type: 'varchar', length: 50 })
  eventType!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'varchar', length: 200 })
  location!: string;

  @Column({ type: 'timestamp' })
  eventTime!: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  operator?: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('warehouses')
export class WarehouseModel {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 50 })
  province!: string;

  @Column({ type: 'varchar', length: 50 })
  city!: string;

  @Column({ type: 'text' })
  address!: string;

  @Column({ type: 'int' })
  capacity!: number;

  @Column({ type: 'varchar', length: 20 })
  status!: 'active' | 'inactive';

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
