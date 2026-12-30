import { CUSTOM_REQUEST_STATUS, ORDER_STATUS } from '../constants/orderStatus';
import { CustomRequest } from '../models/CustomRequest.model';
import { Order } from '../models/Order.model';
import { Product } from '../models/Product.model';

export async function getDashboardAnalytics() {
  const [
    totalProducts,
    activeProducts,
    lowStockProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    pendingCustomRequests,
    revenueAgg,
    recentOrders,
  ] = await Promise.all([
    Product.countDocuments(),
    Product.countDocuments({ isActive: true }),
    Product.find({ isActive: true, stock: { $lte: 5 } })
      .select('name slug stock pricingType price')
      .sort({ stock: 1 })
      .limit(10),
    Order.countDocuments(),
    Order.countDocuments({
      status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING] },
    }),
    Order.countDocuments({ status: ORDER_STATUS.DELIVERED }),
    CustomRequest.countDocuments({
      status: { $in: [CUSTOM_REQUEST_STATUS.NEW, CUSTOM_REQUEST_STATUS.CONTACTED] },
    }),
    Order.aggregate<{ _id: string; total: number }>([
      { $match: { status: { $ne: ORDER_STATUS.CANCELLED } } },
      {
        $group: {
          _id: '$status',
          total: { $sum: '$totalAmount' },
        },
      },
    ]),
    Order.find()
      .select('orderNumber customer.name customer.phone totalAmount status createdAt')
      .sort({ createdAt: -1 })
      .limit(8),
  ]);

  let deliveredRevenue = 0;
  let pipelineRevenue = 0;
  for (const row of revenueAgg) {
    if (row._id === ORDER_STATUS.DELIVERED) {
      deliveredRevenue += row.total;
    } else {
      pipelineRevenue += row.total;
    }
  }

  return {
    kpis: {
      totalProducts,
      activeProducts,
      totalOrders,
      pendingOrders,
      deliveredOrders,
      pendingCustomRequests,
      deliveredRevenue,
      pipelineRevenue,
    },
    lowStockProducts,
    recentOrders,
  };
}

export async function getAggregatedCustomers() {
  return Order.aggregate([
    {
      $group: {
        _id: '$customer.phone',
        name: { $last: '$customer.name' },
        phone: { $first: '$customer.phone' },
        whatsapp: { $last: '$customer.whatsapp' },
        city: { $last: '$shippingAddress.city' },
        orderCount: { $sum: 1 },
        totalSpent: {
          $sum: {
            $cond: [{ $ne: ['$status', ORDER_STATUS.CANCELLED] }, '$totalAmount', 0],
          },
        },
        lastOrderAt: { $max: '$createdAt' },
      },
    },
    { $sort: { lastOrderAt: -1 } },
    { $limit: 100 },
  ]);
}
