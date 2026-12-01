import Link from "next/link";
import { redirect } from "next/navigation";
import { Category, OrderStatus } from "@prisma/client";
import { access, currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { label, localDate, money, slotLabel, validDate } from "@/lib/format";
import { Action, Refresh } from "./controls";
import { Checkout, FloorMap, KitchenDisplay } from "./pos";
import Reports from "./reports";
import { kitchenQueue, salesReport } from "@/lib/pos";

function MenuEditor({ item, owner }) {
  return <Action operation="menu" fixed={{ id: item?.id }} checks={["active", "vegetarian"]}>
    <label>Name<input name="name" required defaultValue={item?.name} /></label>
    <label>Description<textarea name="description" required defaultValue={item?.description} /></label>
    <label>Category<select name="category" defaultValue={item?.category}>{Object.values(Category).map((category) => <option key={category} value={category}>{label(category)}</option>)}</select></label>
    {(owner || !item) ? <label>Price (₹)<input name="rupees" type="number" min=".01" max="5000" step=".01" required defaultValue={item ? item.price / 100 : ""} /></label> : <p className="muted">{money(item.price)}</p>}
    <label className="check"><input name="vegetarian" type="checkbox" defaultChecked={item?.vegetarian ?? true} /> Vegetarian</label>
    <label className="check"><input name="active" type="checkbox" defaultChecked={item?.active ?? true} /> On menu</label>
  </Action>;
}

export default async function Dashboard({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/staff");
  const has = (key) => access[key].includes(user.role);
  const manage = has("manage"), owner = has("owner"), cashier = has("cashier"), kitchen = has("kitchen"), floor = has("floor");
  if (user.role === "COOK") return <div className="shell page stack">
    <div className="split"><h1>{user.name}</h1><Action operation="logout" caption="Sign out" changeRoute="/staff" /></div>
    <KitchenDisplay initial={await kitchenQueue()} />
  </div>;
  const today = localDate();
  const requested = (await searchParams).date;
  const date = typeof requested === "string" && validDate(requested) ? requested : today;
  const start = new Date(date + "T00:00:00+05:30");
  const end = new Date(+start + 86400000);
  const where = manage ? { OR: [
    { createdAt: { gte: start, lt: end } },
    { status: { in: ["PENDING", "PREPARING", "READY", "OUT_FOR_DELIVERY"] } },
    { type: "TABLE", status: "SERVED", invoice: null },
  ] } : floor ? { type: "TABLE", status: { not: "CANCELLED" }, OR: [{ invoice: null }, { waiterId: user.id, invoice: { createdAt: { gte: new Date(today + "T00:00:00+05:30") } } }] }
    : { status: { not: "CANCELLED" }, OR: [{ invoice: null }, { status: "OUT_FOR_DELIVERY" }, { type: "DELIVERY", status: "READY" }, { createdAt: { gte: start, lt: end } }] };
  const [orders, menu, tables, slots, bookings, users, shifts, settings, report, tickets, todayBookings] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, include: { items: true, invoice: true } }),
    manage || floor ? db.menuItem.findMany({ orderBy: { name: "asc" } }) : [],
    manage || floor ? db.cafeTable.findMany({ orderBy: { id: "asc" } }) : [],
    manage ? db.timeSlot.findMany({ orderBy: { id: "asc" } }) : [],
    manage || floor ? db.booking.findMany({ where: { date: manage ? date : today }, orderBy: [{ slotId: "asc" }, { tableId: "asc" }] }) : [],
    manage ? db.user.findMany({ select: { id: true, role: true, username: true, name: true, active: true }, orderBy: { username: "asc" } }) : [],
    manage ? db.shift.findMany({ where: { date } }) : [],
    owner ? db.settings.findUnique({ where: { id: 1 } }) : null,
    manage ? salesReport({ date }) : null,
    kitchen ? kitchenQueue() : [],
    floor && date !== today ? db.booking.findMany({ where: { date: today }, orderBy: { slotId: "asc" } }) : null,
  ]);
  const currentSlot = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const floorTables = floor ? tables.filter((table) => table.active).map(({ id, capacity }) => {
    const open = orders.filter((order) => order.tableId === id && !order.invoice && order.status !== "CANCELLED");
    const reserved = (todayBookings ?? bookings).filter((booking) => booking.date === today && booking.tableId === id);
    const status = open.some((order) => order.billRequested) ? "BILL_REQUESTED" : open.length ? "OCCUPIED" :
      reserved.some((booking) => booking.slotId === currentSlot) ? "RESERVED" : "AVAILABLE";
    return { id, capacity, status, reservations: reserved.map(({ slotId }) => slotLabel(slotId)) };
  }) : [];
  return <div className="shell page stack">
    <Refresh />
    <div className="split"><div><p className="eyebrow">{label(user.role)}</p><h1>Staff dashboard</h1><p className="muted">Signed in as {user.name}</p></div>
      <Action operation="logout" caption="Sign out" changeRoute="/staff" />
    </div>
    {manage && <Reports key={date} initial={report} date={date} />}
    {floor && <FloorMap tables={floorTables} menu={menu.filter((item) => item.active)} />}
    {kitchen && <KitchenDisplay initial={tickets} />}
    <section className="stack"><h2>Orders</h2>
      {!orders.length && <p className="muted">No orders in this view.</p>}
      <div className="cards">{orders.map((order) => <article className="panel stack" key={order.id}>
        <div className="split"><h3>{order.type === "TABLE" ? "Table " + order.tableId : "Delivery"}</h3><strong>{label(order.status)}</strong></div>
        <p className="muted">#{order.id.slice(0, 8)} · {new Date(order.createdAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}</p>
        {(cashier || manage) && order.type === "DELIVERY" && <p>{order.name} · {order.phone}<br />{order.address}, Nashik {order.pincode}</p>}
        {order.items.map((item) => <div key={item.id} className="stack">
          <p>{item.quantity} × {item.name} · {label(item.status)}</p>
        </div>)}
        {(cashier || manage) && <strong>{money(order.total)}</strong>}
        {cashier && order.type === "DELIVERY" && order.status === "PENDING" && !order.acceptedAt && <Action operation="accept" fixed={{ id: order.id }} caption="Accept delivery" />}
        {cashier && order.type === "DELIVERY" && ["READY", "OUT_FOR_DELIVERY"].includes(order.status) &&
          <Action operation="deliveryStatus" fixed={{ id: order.id, status: order.status === "READY" ? "OUT_FOR_DELIVERY" : "DELIVERED" }} caption={order.status === "READY" ? "Dispatch delivery" : "Mark delivered"} />}
        {floor && order.type === "TABLE" && order.status === "READY" && !order.invoice && <Action operation="serve" fixed={{ id: order.id }} caption="Mark served" />}
        {floor && order.type === "TABLE" && order.status === "SERVED" && !order.billRequested && !order.invoice && <Action operation="requestBill" fixed={{ id: order.id }} caption="Request bill" />}
        {(cashier || manage || floor) && order.billRequested && !order.invoice && <p className="status">Bill requested</p>}
        {cashier && !order.invoice && (order.type === "TABLE" ? order.status === "SERVED" : ["READY", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.status)) &&
          <Checkout order={{ id: order.id, name: order.name, total: order.total }} />}
        {order.invoice && (cashier || manage || order.waiterId === user.id) && <Link className="text-link" href={"/staff/invoices/" + order.invoice.number}>Invoice #{order.invoice.number}</Link>}
        {manage && <details><summary>Override order status</summary>
          <Action operation="override" fixed={{ id: order.id }}>
            <label>Status<select name="status" defaultValue={order.status}>{Object.values(OrderStatus).filter((status) => order.type === "TABLE" ? !["OUT_FOR_DELIVERY", "DELIVERED"].includes(status) : status !== "SERVED").map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
          </Action></details>}
      </article>)}</div>
    </section>
    {manage && <>
      <section className="panel stack"><h2>Reservations · {date}</h2>
        <form className="row"><label>Operations date<input type="date" name="date" defaultValue={date} required /></label><button>View date</button></form>
        {!bookings.length && <p>No reservations.</p>}
        {bookings.map((booking) => <div className="split" key={booking.id}><p>Table {booking.tableId} · {slotLabel(booking.slotId)} · {booking.name} · {booking.guests} guest(s) · {booking.phone}</p>
          <details><summary>Cancel booking</summary><Action operation="cancelBooking" fixed={{ id: booking.id }} caption="Confirm cancellation" /></details></div>)}
      </section>
      <section className="panel stack"><h2>Tables and time slots</h2>
        <div className="cards">{[...tables, null].map((table) => <details className="menu-item" key={table?.id ?? "new"}><summary>{table ? "Table " + table.id : "Add table"}</summary>
          <Action operation="table" fixed={table ? { id: table.id } : {}} numeric={table ? ["capacity"] : ["id", "capacity"]} checks={["active"]}>
            {!table && <label>Table number<input name="id" type="number" min={1} max={999} required /></label>}
            <label>Capacity<input name="capacity" type="number" min={1} max={20} required defaultValue={table?.capacity} /></label>
            <label className="check"><input name="active" type="checkbox" defaultChecked={table?.active ?? true} /> Active</label>
          </Action>
        </details>)}</div>
        <div className="cards">{slots.map((slot) => <Action operation="slot" fixed={{ id: slot.id, active: !slot.active }} caption={(slot.active ? "Close " : "Open ") + slotLabel(slot.id)} key={slot.id} />)}</div>
      </section>
      <section className="panel stack"><h2>Menu management</h2><div className="cards">
        {[...menu, null].map((item) => <details className="menu-item" key={item?.id ?? "new"}><summary>{item?.name ?? "Add menu item"}</summary><MenuEditor item={item} owner={owner} /></details>)}
      </div></section>
      <section className="panel stack"><h2>Shifts and attendance · {date}</h2><div className="cards">
        {users.map((member) => {
          const shift = shifts.find((row) => row.userId === member.id);
          return <details className="menu-item" key={member.id + date}><summary>{member.name} · {shift ? shift.present ? "Present" : "Scheduled" : "Unscheduled"}</summary>
            <Action operation="shift" fixed={{ userId: member.id, date }} checks={["present"]}>
              <label>Start<input type="time" name="start" required defaultValue={shift?.start} /></label>
              <label>End<input type="time" name="end" required defaultValue={shift?.end} /></label>
              <label className="check"><input type="checkbox" name="present" defaultChecked={shift?.present} /> Present</label>
            </Action>
          </details>;
        })}
      </div></section>
    </>}
    {owner && <>
      <section className="panel stack"><h2>GST settings</h2>
        <Action operation="gst">
          <label className="check"><input name="enabled" type="checkbox" defaultChecked={settings?.gstBps > 0} /> Charge GST on new orders</label>
          <label>GST rate (%)<input name="percent" type="number" step=".01" min=".01" max="100" required defaultValue={(settings?.gstBps || 500) / 100} /></label>
          <label>Maharashtra GSTIN<input name="gstin" maxLength={15} defaultValue={settings?.gstin ?? ""} /></label>
        </Action>
      </section>
      <section className="panel stack"><h2>Staff accounts</h2><div className="cards">
        {users.map((member) => <details className="menu-item" key={member.id}><summary>{member.username} · {label(member.role)}</summary>
          <Action operation="staffAccount" fixed={{ id: member.id }} checks={["active"]}>
            <label>Display name<input name="name" defaultValue={member.name} required /></label>
            <label>New password<input type="password" name="password" minLength={12} maxLength={128} autoComplete="new-password" /></label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={member.active} /> Active</label>
          </Action>
        </details>)}
      </div></section>
    </>}
  </div>;
}
