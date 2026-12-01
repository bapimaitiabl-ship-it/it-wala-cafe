import { db } from "./db";
import { check, digest, InputError, throttle, token } from "./auth";
import { localDate, validDate } from "./format";

export function phoneNumber(value) {
  const number = String(value ?? "").trim().replace(/^\+91/, "").replace(/\s/g, "");
  check(/^[6-9]\d{9}$/.test(number), "Enter a valid Indian mobile number.");
  return "+91" + number;
}
export function requiredText(value, name, min = 2, max = 120) {
  check(typeof value === "string" && value.trim().length >= min && value.trim().length <= max, "Enter a valid " + name + ".");
  return value.trim();
}
export function integer(value, min, max, name) {
  check(Number.isInteger(value) && value >= min && value <= max, "Enter a valid " + name + ".");
  return value;
}
function validateBooking(date, guests) {
  const now = new Date();
  check(validDate(date) && date >= localDate(now) && date <= localDate(new Date(+now + 90 * 86400000)), "Choose a date within the next 90 days.");
  integer(guests, 1, 20, "guest count");
}
function futureSlot(date, hour) {
  return new Date(date + "T" + String(hour).padStart(2, "0") + ":00:00+05:30") > new Date();
}

export async function availability({ date, guests }) {
  validateBooking(date, guests);
  const [tables, slots, bookings] = await Promise.all([
    db.cafeTable.findMany({ where: { active: true, capacity: { gte: guests } }, orderBy: { id: "asc" } }),
    db.timeSlot.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    db.booking.findMany({ where: { date }, select: { tableId: true, slotId: true } }),
  ]);
  const occupied = new Set(bookings.map(({ tableId, slotId }) => tableId + ":" + slotId));
  return tables.map((table) => ({
    ...table,
    slots: slots.map((slot) => slot.id).filter((hour) => futureSlot(date, hour) && !occupied.has(table.id + ":" + hour)),
  }));
}

export async function book({ date, guests, tableId, slotId, name, phone }) {
  validateBooking(date, guests);
  integer(tableId, 1, 999, "table");
  integer(slotId, 10, 22, "time slot");
  const data = { date, guests, tableId, slotId, name: requiredText(name, "name"), phone: phoneNumber(phone) };
  try {
    return await db.$transaction(async (tx) => {
      const table = await tx.cafeTable.findUnique({ where: { id: tableId } });
      const slot = await tx.timeSlot.findUnique({ where: { id: slotId } });
      check(table?.active && table.capacity >= guests && slot?.active && futureSlot(date, slotId), "That table or slot is unavailable.");
      return tx.booking.create({ data, select: { id: true } });
    });
  } catch (error) {
    if (["P2002", "P2034", "P1008"].includes(error.code)) throw new InputError("Slot availability changed. Refresh availability and try again.", 409);
    throw error;
  }
}

async function verifyRequest(resource, params) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID) throw new InputError("SMS verification is unavailable.", 503);
  const response = await fetch("https://verify.twilio.com/v2/Services/" + encodeURIComponent(TWILIO_VERIFY_SERVICE_SID) + "/" + resource, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(TWILIO_ACCOUNT_SID + ":" + TWILIO_AUTH_TOKEN).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params), signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    if (resource === "VerificationCheck" && [400, 404].includes(response.status)) return false;
    throw new InputError("SMS verification could not be completed. Try again later.", 503);
  }
  return (await response.json()).status === (resource === "Verifications" ? "pending" : "approved");
}

const demoSms = () => process.env.NODE_ENV === "development" && process.env.DEMO_SMS === "true";
export async function sendCode({ phone }) {
  const To = phoneNumber(phone);
  await throttle("sms:all", 30, 600);
  await throttle("sms:" + digest(To), 3, 600);
  if (demoSms()) return { demoCode: "123456" };
  check(await verifyRequest("Verifications", { To, Channel: "sms" }), "Could not send the verification code.");
  return {};
}

export async function confirmCode({ phone, code }) {
  const To = phoneNumber(phone);
  check(/^\d{6}$/.test(code), "Enter the six-digit code.");
  await throttle("code:" + digest(To), 6, 600);
  const approved = demoSms() ? code === "123456" : await verifyRequest("VerificationCheck", { To, Code: code });
  check(approved, "The code is invalid or expired.");
  const proof = token();
  await db.phoneProof.create({ data: { tokenHash: digest(proof), phone: To, expiresAt: new Date(Date.now() + 600000) } });
  return { proof };
}

export function kitchenNotes(value) {
  if (value == null || value === "") return null;
  check(typeof value === "string" && value.length <= 400, "Kitchen notes must be at most 400 characters.");
  return value.trim() || null;
}

export async function createOrder(tx, cart, data) {
  check(Array.isArray(cart) && cart.length > 0 && cart.length <= 30, "Add items to your order.");
  const quantities = new Map();
  for (const entry of cart) {
    check(typeof entry?.id === "string" && !quantities.has(entry.id), "Invalid cart.");
    quantities.set(entry.id, integer(entry.quantity, 1, 20, "quantity"));
  }
  const menu = await tx.menuItem.findMany({ where: { id: { in: [...quantities.keys()] }, active: true } });
  check(menu.length === quantities.size, "An item is no longer available. Refresh the menu.");
  const items = menu.map(({ id, name, price }) => ({ menuItemId: id, name, unitPrice: price, quantity: quantities.get(id) }));
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const gstBps = (await tx.settings.findUnique({ where: { id: 1 } }))?.gstBps ?? 0;
  const gst = Math.round(subtotal * gstBps / 10000);
  return tx.order.create({ data: { ...data, subtotal, gstBps, gst, total: subtotal + gst, items: { create: items } }, select: { id: true } });
}

export async function delivery({ phone, proof, cart, name, address, pincode, notes }) {
  const number = phoneNumber(phone);
  check(typeof proof === "string" && proof.length === 43, "Verify your phone number.");
  const serviceArea = (process.env.DELIVERY_PINCODES ?? "").split(",").map((pin) => pin.trim());
  check(typeof pincode === "string" && /^\d{6}$/.test(pincode) && serviceArea.includes(pincode), "This PIN code is outside our Nashik delivery area.");
  return db.$transaction(async (tx) => {
    const consumed = await tx.phoneProof.deleteMany({ where: { tokenHash: digest(proof), phone: number, expiresAt: { gt: new Date() } } });
    check(consumed.count === 1, "Verify your phone number again.");
    return createOrder(tx, cart, { type: "DELIVERY", name: requiredText(name, "name"), phone: number, address: requiredText(address, "street address", 8, 300), pincode, notes: kitchenNotes(notes) });
  });
}
