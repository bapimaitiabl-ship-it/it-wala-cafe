"use client";
import { useEffect, useState } from "react";
import { label, money } from "@/lib/format";
import { request } from "@/lib/request";

export default function Tracker({ initialId }) {
  const [entry, setEntry] = useState(initialId);
  const [id, setId] = useState(initialId);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      try {
        const current = await request("track", { id });
        if (!cancelled) { setOrder(current); setError(""); }
      } catch (failure) {
        if (!cancelled) { setOrder(null); setError(failure.message); }
      }
    }
    load();
    const interval = setInterval(load, 10000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [id]);
  const status = order?.status === "READY" ? "PREPARING" : order?.status;
  const stages = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
  return <div className="shell page"><section className="narrow stack">
    <h1>Track delivery</h1>
    <form className="panel stack" onSubmit={(event) => { event.preventDefault(); const value = entry.trim(); if (value !== id) { setOrder(null); setError(""); setId(value); } }}>
      <label>Order reference<input value={entry} required onChange={(event) => setEntry(event.target.value)} maxLength={36} /></label>
      <button>Track order</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {id && !order && !error && <p role="status">Looking up your order…</p>}
    {order && <section className="panel stack" aria-live="polite"><h2>{label(status)}</h2><strong>{money(order.total)}</strong>
      {status !== "CANCELLED" && <ol className="stack">{stages.map((stage, index) => <li key={stage} aria-current={stage === status ? "step" : undefined} className={index <= stages.indexOf(status) ? "status" : "muted"}>{label(stage)}</li>)}</ol>}
    </section>}
  </section></div>;
}
