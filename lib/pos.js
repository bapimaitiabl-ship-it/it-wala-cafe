import { authorize, check, InputError } from "./auth";
import { db } from "./db";
import { gstSplit, localDate, validDate } from "./format";

export const kitchenQueue = () => db.order.findMany({
  where: { acceptedAt: { not: null }, status: { in: ["PENDING", "PREPARING"] } },
  orderBy: [{ acceptedAt: "asc" }, { id: "asc" }],
  select: {
    id: true, type: true, tableId: true, status: true, acceptedAt: true, notes: true,
    items: { select: { id: true, name: true, quantity: true, status: true } },
  },
});

export async function invoiceFor(user, number) {
  if (!Number.isInteger(number) || number < 1 || number > 2147483647) return null;
  const invoice = await db.invoice.findUnique({
    where: { number },
    include: { cashier: { select: { name: true } }, payments: true, order: { include: { items: true } } },
  });
  if (user.role === "WAITER" && (invoice?.order.type !== "TABLE" || invoice.order.waiterId !== user.id)) return null;
  return invoice && {
    number, createdAt: invoice.createdAt, cashierName: invoice.cashierName ?? invoice.cashier.name,
    gstin: invoice.gstin, sellerName: invoice.sellerName, sellerAddress: invoice.sellerAddress,
    serviceCode: invoice.serviceCode, buyerName: invoice.buyerName, buyerAddress: invoice.buyerAddress, buyerGstin: invoice.buyerGstin,
    payments: invoice.payments.length ? invoice.payments.map(({ method, amount }) => ({ method, amount })) : [{ method: invoice.method, amount: invoice.order.total }],
    order: {
      type: invoice.order.type, tableId: invoice.order.tableId, address: invoice.order.address, pincode: invoice.order.pincode,
      subtotal: invoice.order.subtotal, gstBps: invoice.order.gstBps, total: invoice.order.total,
      ...gstSplit(invoice.order.gst),
      items: invoice.order.items.map(({ id, name, unitPrice, quantity }) => ({ id, name, unitPrice, quantity })),
    },
  };
}

export async function invoiceDetails({ number }) {
  const user = await authorize("invoice");
  const invoice = await invoiceFor(user, number);
  if (!invoice) throw new InputError("Invoice unavailable.", 404);
  return invoice;
}

const day = 86400000;
export async function salesReport({ period = "daily", date = localDate() }) {
  check(typeof date === "string" && validDate(date), "Enter a valid report date.");
  check(["daily", "weekly", "monthly"].includes(period), "Choose a report period.");
  let start = new Date(date + "T00:00:00+05:30");
  let end = new Date(+start + day);
  if (period === "weekly") {
    const weekday = new Date(date + "T00:00:00Z").getUTCDay();
    start = new Date(+start - ((weekday + 6) % 7) * day);
    end = new Date(+start + 7 * day);
  }
  if (period === "monthly") {
    start = new Date(date.slice(0, 7) + "-01T00:00:00+05:30");
    const next = new Date(date + "T00:00:00Z");
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    end = new Date(next.toISOString().slice(0, 10) + "T00:00:00+05:30");
  }
  const range = { gte: start, lt: end };
  const [invoices, waiterCounts, users] = await db.$transaction([
    db.invoice.findMany({
      where: { createdAt: range },
      select: { cashierId: true, method: true, payments: true, gstin: true, order: { select: {
        type: true, subtotal: true, gst: true, gstBps: true, total: true,
        items: { select: { menuItemId: true, name: true, quantity: true, unitPrice: true } },
      } } },
    }),
    db.order.groupBy({ by: ["waiterId"], where: { createdAt: range, waiterId: { not: null }, status: { not: "CANCELLED" } }, _count: { _all: true } }),
    db.user.findMany({ where: { role: { in: ["OWNER", "WAITER", "CASHIER"] } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
  ]);
  const sales = { TABLE: { bills: 0, total: 0 }, DELIVERY: { bills: 0, total: 0 } };
  const tax = { taxable: 0, cgst: 0, sgst: 0 };
  const tenders = { CASH: 0, UPI: 0, CARD: 0 };
  const cashiers = new Map();
  const items = new Map();
  for (const invoice of invoices) {
    const { order } = invoice;
    sales[order.type].bills++;
    sales[order.type].total += order.total;
    if (invoice.gstin && order.gstBps > 0) {
      const { cgst, sgst } = gstSplit(order.gst);
      tax.taxable += order.subtotal;
      tax.cgst += cgst;
      tax.sgst += sgst;
    }
    cashiers.set(invoice.cashierId, (cashiers.get(invoice.cashierId) ?? 0) + 1);
    for (const payment of invoice.payments.length ? invoice.payments : [{ method: invoice.method, amount: order.total }]) {
      tenders[payment.method] += payment.amount;
    }
    for (const item of order.items) {
      const row = items.get(item.menuItemId) ?? { id: item.menuItemId, name: item.name, units: 0, value: 0 };
      row.units += item.quantity;
      row.value += item.quantity * item.unitPrice;
      items.set(item.menuItemId, row);
    }
  }
  const waiters = new Map(waiterCounts.map(({ waiterId, _count }) => [waiterId, _count._all]));
  const staff = users.map(({ id, name, role }) => ({ id, name, role, orders: waiters.get(id) ?? 0, bills: cashiers.get(id) ?? 0 }));
  return { period, from: localDate(start), through: localDate(new Date(+end - 1)), sales, tax, tenders, staff, items: [...items.values()].sort((a, b) => b.units - a.units || b.value - a.value || a.name.localeCompare(b.name)) };
}
