export interface WhatsAppOrderSummaryInput {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  items: Array<{
    name: string;
    quantity: number;
    lineTotal: number;
    customizationValues?: Record<string, string>;
  }>;
  totalAmount: number;
  storeWhatsappNumber?: string;
}

export function buildOrderWhatsAppUrl(input: WhatsAppOrderSummaryInput): string {
  const rawNumber = (input.storeWhatsappNumber || '+918233277125').replace(/\D/g, '');
  const lines: string[] = [
    `Hello Gift & more! I just placed a Cash on Delivery order.`,
    ``,
    `*Order ID:* ${input.orderNumber}`,
    `*Name:* ${input.customerName}`,
    `*Phone:* ${input.phone}`,
    `*Address:* ${input.address}`,
    ``,
    `*Items:*`,
  ];

  for (const item of input.items) {
    lines.push(`- ${item.name} x${item.quantity} (Rs. ${item.lineTotal})`);
    if (item.customizationValues && Object.keys(item.customizationValues).length > 0) {
      const customText = Object.entries(item.customizationValues)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      lines.push(`  _Custom:_ ${customText}`);
    }
  }

  lines.push(``);
  lines.push(`*Total (COD):* Rs. ${input.totalAmount}`);

  const encoded = encodeURIComponent(lines.join('\n'));
  return `https://wa.me/${rawNumber}?text=${encoded}`;
}
