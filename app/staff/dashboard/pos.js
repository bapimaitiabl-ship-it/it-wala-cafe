"use client";

import { useEffect, useRef, useState } from "react";
import { label, money } from "@/lib/format";
import { request } from "@/lib/request";
import { Action } from "./controls";

const paymentMethods = ["CASH", "UPI", "CARD"];

export function Checkout({ order }) {
  const [amounts, setAmounts] = useState({ CASH: (order.total / 100).toFixed(2), UPI: "", CARD: "" });
  const total = paymentMethods.reduce((sum, method) => sum + Math.round((Number(amounts[method]) || 0) * 100), 0);
  return <Action operation="pay" fixed={{ id: order.id }} caption="Close bill and issue invoice">
    <fieldset className="stack">
      <legend>Payment · {money(order.total)}</legend>
      {paymentMethods.map((method) => <label key={method}>{method === "UPI" ? method : label(method)} (₹)
        <input name={method} type="number" min="0" max={order.total / 100} step=".01" value={amounts[method]} onChange={(event) => setAmounts({ ...amounts, [method]: event.target.value })} />
      </label>)}
      <p aria-live="polite">{total > order.total ? "Over by " : "Remaining "}{money(Math.abs(order.total - total))}</p>
    </fieldset>
    <details><summary>Buyer invoice details</summary>
      <label>Buyer name<input name="buyerName" maxLength={120} defaultValue={order.name || ""} /></label>
      <label>Buyer address<textarea name="buyerAddress" maxLength={350} /></label>
      <label>Buyer GSTIN<input name="buyerGstin" maxLength={15} /></label>
    </details>
  </Action>;
}

function elapsed(since, now) {
  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function KitchenDisplay({ initial }) {
  const [tickets, setTickets] = useState(initial);
  const [now, setNow] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const queueVersion = useRef(0);
  useEffect(() => {
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    let active = true;
    let timer;
    async function refresh() {
      const version = queueVersion.current;
      try {
        const data = await request("kitchen");
        if (active && version === queueVersion.current) { setTickets(data); setError(""); }
      } catch (failure) {
        if (active) setError(failure.message);
      } finally {
        if (active) timer = setTimeout(refresh, 4000);
      }
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, []);

  async function markReady(id) {
    setBusy(id);
    try {
      await request("staff", { operation: "kitchenReady", id });
      queueVersion.current++;
      setError("");
      setTickets((current) => current.filter((ticket) => ticket.id !== id));
    } catch (failure) { setError(failure.message); }
    finally { setBusy(null); }
  }

  return <section className="stack">
    <div className="split"><h2>Kitchen display</h2><span className="status">{tickets.length} open</span></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!tickets.length && <p className="muted">No open kitchen tickets.</p>}
    <div className="cards">{tickets.map((ticket) => <article className="panel stack" key={ticket.id}>
      <div className="split"><h3>{ticket.type === "TABLE" ? "Dine-in · Table " + ticket.tableId : "Home delivery"}</h3>
        <time className="ticket-timer" aria-label="Time since accepted">{now === null ? "—" : elapsed(ticket.acceptedAt, now)}</time></div>
      <p className="muted">#{ticket.id.slice(0, 8)} · {label(ticket.status)}</p>
      <ul className="ticket-items">{ticket.items.map((item) => <li key={item.id}>{item.quantity} × {item.name}{item.status === "READY" ? " · Ready" : ""}</li>)}</ul>
      {ticket.notes && <p className="ticket-note"><strong>Kitchen notes</strong><br />{ticket.notes}</p>}
      <button disabled={busy !== null} onClick={() => markReady(ticket.id)}>{busy === ticket.id ? "Saving…" : "Mark ready"}</button>
    </article>)}</div>
  </section>;
}

export function FloorMap({ tables, menu }) {
  return <section className="panel stack"><h2>Table floor map</h2>
    <div className="cards">{tables.map(({ id, capacity, status, reservations }) => <details className="menu-item floor-table stack" key={id} data-status={status}>
      <summary><strong>Table {id}</strong> · {capacity} seats <span className="floor-status">{label(status)}</span></summary>
      {reservations.length > 0 && <p className="muted">Reservations today · {reservations.join(", ")}</p>}
      <Action operation="tableOrder" fixed={{ tableId: id }} caption="Send to kitchen">
        {menu.map((item) => <label key={item.id}>{item.name} · {money(item.price)}<input name={"item-" + item.id} type="number" min={0} max={20} defaultValue={0} /></label>)}
        <label>Kitchen notes<textarea name="notes" maxLength={400} /></label>
      </Action>
    </details>)}</div>
  </section>;
}
