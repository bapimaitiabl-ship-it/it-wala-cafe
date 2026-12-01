import { db } from "@/lib/db";
import { authorize, check, InputError, login, logout } from "@/lib/auth";
import { availability, book, confirmCode, delivery, sendCode } from "@/lib/customer";
import { staff } from "@/lib/staff";
import { invoiceDetails, kitchenQueue, salesReport } from "@/lib/pos";

const actions = new Map(Object.entries({
  availability, book, sendCode, confirmCode, delivery, login, logout, staff,
  invoice: invoiceDetails,
  async kitchen() {
    await authorize("kitchen");
    return kitchenQueue();
  },
  async reports(filters) {
    await authorize("manage");
    return salesReport(filters);
  },
  async track({ id }) {
    check(typeof id === "string" && /^[0-9a-f-]{36}$/.test(id), "Enter your delivery reference.");
    const order = await db.order.findFirst({ where: { id, type: "DELIVERY" }, select: { status: true, total: true, createdAt: true } });
    if (!order) throw new InputError("Delivery order was not found.", 404);
    return order;
  },
}));

export async function POST(request, { params }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if ((origin && new URL(origin).host !== host) || request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "Origin is not allowed." }, { status: 403 });
  }
  const handler = actions.get((await params).action);
  if (!handler) return Response.json({ error: "Unknown action." }, { status: 404 });
  try {
    const raw = await request.text();
    check(raw.length <= 16000, "Request is too large.");
    let payload;
    try { payload = JSON.parse(raw); }
    catch { throw new InputError("Invalid request."); }
    check(payload && typeof payload === "object" && !Array.isArray(payload), "Invalid request.");
    return Response.json((await handler(payload)) ?? {}, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: error.message }, { status: error.status });
    if (["P2002", "P2025", "P2034", "P1008"].includes(error.code)) {
      return Response.json({ error: "The record changed or already exists. Refresh and try again." }, { status: 409 });
    }
    console.error("Cafe request failed", error.code ?? error.name);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
