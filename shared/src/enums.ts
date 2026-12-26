/** No JSON os enums são números; nos filtros da URL valem o nome ou o número. */
export const OrderStatus = { Pending: 0, InProduction: 1, Shipped: 2, Delivered: 3, Cancelled: 4 } as const
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus]

export const ServiceOrderStatus = { Scheduled: 0, InRoute: 1, Delivered: 2, Cancelled: 3 } as const
export type ServiceOrderStatus = (typeof ServiceOrderStatus)[keyof typeof ServiceOrderStatus]

export const ProductionStatus = { Planned: 0, InProgress: 1, Completed: 2, Cancelled: 3 } as const
export type ProductionStatus = (typeof ProductionStatus)[keyof typeof ProductionStatus]

export const ExpenseCategory = { Materials: 0, Labor: 1, Logistics: 2, Utilities: 3, Other: 99 } as const
export type ExpenseCategory = (typeof ExpenseCategory)[keyof typeof ExpenseCategory]
