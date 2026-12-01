"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { request } from "@/lib/request";

export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function Action({ operation, fixed = {}, children, caption = "Save", className = "stack", numeric = [], checks = [], changeRoute }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  return <form className={className} onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    for (const key of numeric) values[key] = Number(values[key]);
    for (const key of checks) values[key] = values[key] === "on";
    if (operation === "menu" && "rupees" in values) values.price = Math.round(values.rupees * 100);
    if (operation === "gst") values.gstBps = Math.round(values.percent * 100);
    if (operation === "gst" && values.enabled !== "on") values.gstBps = 0;
    if (operation === "pay") {
      values.payments = ["CASH", "UPI", "CARD"].map((method) => ({ method, amount: Math.round(Number(values[method]) * 100) })).filter(({ amount }) => amount > 0);
      for (const method of ["CASH", "UPI", "CARD"]) delete values[method];
    }
    if (operation === "tableOrder") {
      values.cart = Object.entries(values).filter(([key, value]) => key.startsWith("item-") && Number(value) > 0)
        .map(([key, quantity]) => ({ id: key.slice(5), quantity: Number(quantity) }));
      for (const key of Object.keys(values)) if (key.startsWith("item-")) delete values[key];
    }
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const data = operation === "logout" ? await request("logout") : await request("staff", { ...values, ...fixed, operation });
      if (changeRoute) router.replace(changeRoute);
      if (operation === "tableOrder") form.reset();
      if (operation === "staffAccount" && form.elements.password) form.elements.password.value = "";
      if (operation === "pay") router.push("/staff/invoices/" + data.number);
      setResult(data.number ?? "Saved.");
      router.refresh();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }}>
    {children}<button disabled={busy}>{busy ? "Working…" : caption}</button>
    {result && <span className="status" role="status">{typeof result === "number" ? <Link href={"/staff/invoices/" + result}>Open invoice #{result}</Link> : result}</span>}
    {error && <span className="error" role="alert">{error}</span>}
  </form>;
}
