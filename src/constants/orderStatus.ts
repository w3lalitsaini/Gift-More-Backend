export const ORDER_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  PREPARING: 'preparing',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ORDER_STATUS_LIST: OrderStatus[] = Object.values(ORDER_STATUS);

export const CUSTOM_REQUEST_STATUS = {
  NEW: 'new',
  CONTACTED: 'contacted',
  QUOTED: 'quoted',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CLOSED: 'closed',
} as const;

export type CustomRequestStatus =
  (typeof CUSTOM_REQUEST_STATUS)[keyof typeof CUSTOM_REQUEST_STATUS];

export const CUSTOM_REQUEST_STATUS_LIST: CustomRequestStatus[] = Object.values(
  CUSTOM_REQUEST_STATUS
);
