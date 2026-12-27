import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/** Colunas repetidas entre as tabelas. Instantes são texto ISO em UTC. */
const id = () => text('id').primaryKey()
const createdAt = () => text('created_at').notNull()
const updatedAt = () => text('updated_at')

export const customers = sqliteTable('customers', {
  id: id(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  address: text('address'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const expenses = sqliteTable('expenses', {
  id: id(),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  category: integer('category').notNull(),
  expenseDate: text('expense_date').notNull(),
  notes: text('notes'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const products = sqliteTable('products', {
  id: id(),
  name: text('name').notNull(),
  description: text('description'),
  defaultSalePriceCents: integer('default_sale_price_cents').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const productParts = sqliteTable(
  'product_parts',
  {
    id: id(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    measurements: text('measurements'),
    quantity: integer('quantity').notNull(),
  },
  (table) => [index('product_parts_product_id_idx').on(table.productId)],
)

export const productionSchedules = sqliteTable(
  'production_schedules',
  {
    id: id(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    scheduledDate: text('scheduled_date').notNull(),
    quantity: integer('quantity').notNull(),
    status: integer('status').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('production_schedules_product_id_idx').on(table.productId)],
)

export const productionScheduleParts = sqliteTable(
  'production_schedule_parts',
  {
    id: id(),
    productionScheduleId: text('production_schedule_id')
      .notNull()
      .references(() => productionSchedules.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    measurements: text('measurements'),
    quantity: integer('quantity').notNull(),
  },
  (table) => [index('production_schedule_parts_production_schedule_id_idx').on(table.productionScheduleId)],
)

export const orders = sqliteTable(
  'orders',
  {
    id: id(),
    code: text('code').notNull(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    status: integer('status').notNull(),
    totalAmountCents: integer('total_amount_cents').notNull(),
    deliveryDate: text('delivery_date'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('orders_customer_id_idx').on(table.customerId)],
)

export const orderItems = sqliteTable(
  'order_items',
  {
    id: id(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
  },
  (table) => [
    index('order_items_order_id_idx').on(table.orderId),
    index('order_items_product_id_idx').on(table.productId),
  ],
)

export const serviceOrders = sqliteTable(
  'service_orders',
  {
    id: id(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    scheduledDate: text('scheduled_date').notNull(),
    status: integer('status').notNull(),
    responsible: text('responsible'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('service_orders_order_id_idx').on(table.orderId),
    index('service_orders_customer_id_idx').on(table.customerId),
  ],
)

export const serviceOrderItems = sqliteTable(
  'service_order_items',
  {
    id: id(),
    serviceOrderId: text('service_order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    orderItemId: text('order_item_id').references(() => orderItems.id, { onDelete: 'set null' }),
    /** Avulso, que não veio do pedido. Continua assim se o vínculo se perder. */
    isExtra: integer('is_extra', { mode: 'boolean' }).notNull().default(false),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
  },
  (table) => [
    index('service_order_items_service_order_id_idx').on(table.serviceOrderId),
    index('service_order_items_order_item_id_idx').on(table.orderItemId),
  ],
)
