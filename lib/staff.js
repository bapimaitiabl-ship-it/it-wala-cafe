import { db } from "./db";
import { authorize, check } from "./auth";
import { createOrder, integer, kitchenNotes, requiredText } from "./customer";
import { cafeAddress, validDate } from "./format";
import { hashPassword } from "./password.mjs";
import { Category, OrderStatus, PaymentMethod } from "@prisma/client";

export async function staff({ operation, ...data }) {
  const { id, active, status } = data;
  switch (operation) {
    case "menu": {
      const user = await authorize("manage");
      const item = id ? await db.menuItem.findUniqueOrThrow({ where: { id } }) : null;
      check(Object.values(Category).includes(data.category), "Choose a category.");
      const values = {
        name: requiredText(data.name, "item name"),
        description: requiredText(data.description, "description", 2, 500),
        category: data.category, vegetarian: data.vegetarian === true,
        active: active === true,
      };
      if (!item || user.role === "OWNER") values.price = integer(data.price, 1, 500000, "price");
      if (item) await db.menuItem.update({ where: { id }, data: values });
      else await db.menuItem.create({ data: values });
      break;
    }
    case "table": {
      await authorize("manage");
      integer(id, 1, 999, "table number");
      const values = { capacity: integer(data.capacity, 1, 20, "capacity"), active: active === true };
      await db.cafeTable.upsert({ where: { id }, update: values, create: { id, ...values } });
      break;
    }
    case "slot": {
      await authorize("manage");
      integer(id, 10, 22, "slot");
      await db.timeSlot.update({ where: { id }, data: { active: active === true } });
      break;
    }
    case "cancelBooking": {
      await authorize("manage");
      await db.booking.delete({ where: { id } });
      break;
    }
    case "shift": {
      await authorize("manage");
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      const { userId, date, start, end } = data;
      check(validDate(date) && time.test(start) && time.test(end) && start < end, "Enter a date and a valid same-day shift.");
      const values = { start, end, present: data.present === true };
      await db.shift.upsert({ where: { userId_date: { userId, date } }, update: values, create: { userId, date, ...values } });
      break;
    }
    case "staffAccount": {
      const owner = await authorize("owner");
      check(id !== owner.id || active === true, "Keep your owner account enabled.");
      const values = { name: requiredText(data.name, "staff name"), active: active === true };
      if (data.password) values.passwordHash = hashPassword(requiredText(data.password, "password of at least 12 characters", 12, 128));
      await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id }, data: values });
        if (values.passwordHash || !values.active) await tx.session.deleteMany({ where: { userId: id } });
      });
      break;
    }
    case "gst": {
      await authorize("owner");
      const gstBps = integer(data.gstBps, 0, 10000, "GST rate");
      const gstin = String(data.gstin ?? "").trim().toUpperCase();
      check((!gstin && gstBps === 0) || /^27[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gstin), "Enter a Maharashtra GSTIN.");
      await db.settings.upsert({ where: { id: 1 }, create: { id: 1, gstBps, gstin }, update: { gstBps, gstin } });
      break;
    }
    case "tableOrder": {
      const user = await authorize("floor");
      const tableId = integer(data.tableId, 1, 999, "table");
      return db.$transaction(async (tx) => {
        check((await tx.cafeTable.findUnique({ where: { id: tableId } }))?.active, "Choose an active table.");
        return createOrder(tx, data.cart, { type: "TABLE", tableId, waiterId: user.id, acceptedAt: new Date(), notes: kitchenNotes(data.notes) });
      });
    }
    case "accept": {
      await authorize("cashier");
      const result = await db.order.updateMany({ where: { id, type: "DELIVERY", status: "PENDING", acceptedAt: null }, data: { acceptedAt: new Date() } });
      check(result.count === 1, "This order is already accepted or unavailable.");
      break;
    }
    case "kitchenReady": {
      await authorize("kitchen");
      await db.$transaction(async (tx) => {
        const result = await tx.order.updateMany({
          where: { id, acceptedAt: { not: null }, status: { in: ["PENDING", "PREPARING"] } },
          data: { status: "READY" },
        });
        check(result.count === 1, "This ticket is unavailable.");
        await tx.orderItem.updateMany({ where: { orderId: id, status: { in: ["PENDING", "PREPARING"] } }, data: { status: "READY" } });
      });
      break;
    }
    case "kitchen": {
      await authorize("kitchen");
      check(["PREPARING", "READY"].includes(status), "Invalid kitchen status.");
      await db.$transaction(async (tx) => {
        const item = await tx.orderItem.findUnique({ where: { id }, include: { order: true } });
        check(item?.order.acceptedAt && ["PENDING", "PREPARING"].includes(item.order.status), "This ticket is unavailable.");
        check(item.status === (status === "PREPARING" ? "PENDING" : "PREPARING"), "This item already moved to another status.");
        await tx.orderItem.update({ where: { id }, data: { status } });
        const outstanding = await tx.orderItem.count({ where: { orderId: item.orderId, status: { in: ["PENDING", "PREPARING"] } } });
        await tx.order.update({ where: { id: item.orderId }, data: { status: outstanding ? "PREPARING" : "READY" } });
      });
      break;
    }
    case "serve":
    case "requestBill": {
      await authorize("floor");
      await db.$transaction(async (tx) => {
        const result = await tx.order.updateMany({
          where: { id, type: "TABLE", status: operation === "serve" ? "READY" : "SERVED", invoice: null },
          data: operation === "serve" ? { status: "SERVED" } : { billRequested: true },
        });
        check(result.count === 1, "This table order is unavailable.");
        if (operation === "serve") await tx.orderItem.updateMany({ where: { orderId: id }, data: { status: "SERVED" } });
      });
      break;
    }
    case "deliveryStatus": {
      await authorize("cashier");
      check(["OUT_FOR_DELIVERY", "DELIVERED"].includes(status), "Invalid delivery status.");
      const result = await db.order.updateMany({
        where: { id, type: "DELIVERY", status: status === "DELIVERED" ? "OUT_FOR_DELIVERY" : "READY" },
        data: { status },
      });
      check(result.count === 1, "The order is not ready for this update.");
      break;
    }
    case "override": {
      await authorize("manage");
      check(Object.values(OrderStatus).includes(status), "Choose an order status.");
      await db.$transaction(async (tx) => {
        const order = await tx.order.findUnique({ where: { id }, include: { invoice: true } });
        check(order && (!order.invoice || (order.type === "DELIVERY" && ["READY", "OUT_FOR_DELIVERY", "DELIVERED"].includes(status))), "This status is unavailable for a paid order.");
        check(order.type === "DELIVERY" ? status !== "SERVED" : !["OUT_FOR_DELIVERY", "DELIVERED"].includes(status), "Status does not match order type.");
        const itemStatus = { PENDING: "PENDING", PREPARING: "PREPARING", READY: "READY", SERVED: "SERVED", OUT_FOR_DELIVERY: "READY", DELIVERED: "READY" }[status];
        if (itemStatus) await tx.orderItem.updateMany({ where: { orderId: id }, data: { status: itemStatus } });
        await tx.order.update({ where: { id }, data: { status, acceptedAt: order.acceptedAt ?? (itemStatus && status !== "PENDING" ? new Date() : null) } });
      });
      break;
    }
    case "pay": {
      const user = await authorize("cashier");
      return db.$transaction(async (tx) => {
        const order = await tx.order.findUnique({ where: { id }, include: { invoice: true } });
        check(order && !order.invoice && order.acceptedAt && (order.type === "TABLE" ? order.status === "SERVED" : ["READY", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.status)), "This order cannot be billed.");
        const payments = data.payments === undefined ? [{ method: data.method, amount: order.total }] : data.payments;
        check(Array.isArray(payments) && payments.length >= 1 && payments.length <= 3, "Enter at least one payment.");
        const methods = new Set();
        let paid = 0;
        for (const payment of payments) {
          check(Object.values(PaymentMethod).includes(payment?.method) && !methods.has(payment.method), "Choose a different method for each payment.");
          methods.add(payment.method);
          paid += integer(payment.amount, 1, order.total, "payment amount in paise");
        }
        check(paid === order.total, "Payments must add up to the grand total.");
        const settings = await tx.settings.findUnique({ where: { id: 1 } });
        check(!order.gstBps || settings?.gstin, "Configure the cafe GSTIN before issuing this invoice.");
        const serviceCode = process.env.CAFE_SERVICE_CODE?.trim() || null;
        const buyerGstin = kitchenNotes(data.buyerGstin)?.toUpperCase() || null;
        const buyerName = kitchenNotes(data.buyerName) || order.name || null;
        const buyerAddress = kitchenNotes(data.buyerAddress) ||
          (order.address ? order.address + ", Nashik, Maharashtra (27) " + order.pincode : null);
        check(!settings?.gstin || (/^\d{4,8}$/.test(serviceCode) && process.env.CAFE_ADDRESS?.trim() && process.env.CAFE_LEGAL_NAME?.trim()), "Configure the cafe's registered name, address and service code before issuing a tax invoice.");
        check(!buyerGstin || (/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(buyerGstin) && buyerName && buyerAddress), "Enter a valid buyer GSTIN, name and address.");
        check(!settings?.gstin || order.total < 5000000 || (buyerName && buyerAddress), "Enter the buyer name and address for this invoice.");
        check((buyerName?.length ?? 0) <= 120 && (buyerAddress?.length ?? 0) <= 350, "The buyer name or address is too long.");
        return tx.invoice.create({
          data: {
            orderId: id, cashierId: user.id, cashierName: user.name, method: payments[0].method, gstin: settings?.gstin,
            payments: { create: payments.map(({ method, amount }) => ({ method, amount })) },
            sellerAddress: cafeAddress(), sellerName: process.env.CAFE_LEGAL_NAME?.trim() || "IT Wala Cafe",
            serviceCode, buyerName, buyerAddress, buyerGstin,
          }, select: { number: true },
        });
      });
    }
    default:
      check(false, "Unknown staff action.");
  }
  return {};
}
