"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, ShoppingBag } from "lucide-react";
import { label, money } from "@/lib/format";
import { request } from "@/lib/request";

const categories = ["COFFEE", "BEVERAGES", "SNACKS", "MAIN_COURSE", "COMBOS"];

export default function Menu({ items, gstBps }) {
  const [category, setCategory] = useState("");
  const [cart, setCart] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [proof, setProof] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  useEffect(() => {
    try { setCart(JSON.parse(localStorage.getItem("cafe-cart")) || {}); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem("cafe-cart", JSON.stringify(cart)); } catch {} }
  }, [cart, loaded]);
  function change(id, amount) {
    setCart((current) => ({ ...current, [id]: Math.max(0, Math.min(20, (Number(current[id]) || 0) + amount)) }));
  }
  const lines = items.filter(({ id }) => Number.isInteger(cart[id]) && cart[id] > 0 && cart[id] <= 20);
  const subtotal = lines.reduce((total, line) => total + line.price * cart[line.id], 0);
  async function run(operation) {
    setBusy(true);
    setError("");
    setMessage("");
    try { await operation(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  function checkout(event) {
    event.preventDefault();
    const details = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => {
      const result = await request("delivery", { ...details, phone, proof, cart: lines.map(({ id }) => ({ id, quantity: cart[id] })) });
      setReference(result.id);
      setCart({});
      setProof("");
      setSent(false);
      setCode("");
    });
  }
  return <div className="shell page stack">
    <p className="eyebrow">IT WALA CAFE</p><h1>The menu</h1>
    <div className="columns">
      <section className="stack" aria-label="Cafe menu">
        <div className="row">{["", ...categories].map((key) => <button className="chip" key={key} aria-pressed={key === category} onClick={() => setCategory(key)}>{key ? label(key) : "All items"}</button>)}</div>
        {categories.filter((key) => !category || key === category).map((key) => {
          const group = items.filter((item) => item.category === key);
          if (!group.length) return category ? <p key={key}>No items in this category right now.</p> : null;
          return <section className="stack" key={key}><h2>{label(key)}</h2><div className="cards">
            {group.map((item) => <article className="menu-item" key={item.id}>
              <div className="split"><h3>{item.name}</h3><strong className="price">{money(item.price)}</strong></div>
              <span className={item.vegetarian ? "diet" : "diet nonveg"}>● {item.vegetarian ? "Veg" : "Non-Veg"}</span>
              <p className="muted">{item.description}</p>
              <button type="button" className="secondary" disabled={!loaded || cart[item.id] >= 20} onClick={() => change(item.id, 1)}><Plus size={16} /> Add to Cart {cart[item.id] > 0 && "(" + cart[item.id] + ")"}</button>
            </article>)}
          </div></section>;
        })}
        {!items.length && !category && <p>No menu items are available right now.</p>}
      </section>
      <aside id="cart" className="panel stack"><h2 className="row"><ShoppingBag size={22} /> Delivery cart</h2>
        {reference && <p className="status">Order placed. <Link className="text-link" href={"/track?id=" + reference}>Track your order</Link></p>}
        {!lines.length ? <p className="muted">Your cart is empty.</p> : <>
          {lines.map((item) => <div key={item.id} className="stack">
            <div className="split"><span>{item.name}</span><span>{money(item.price * cart[item.id])}</span></div>
            <div className="row"><button aria-label={"Remove one " + item.name} className="secondary" onClick={() => change(item.id, -1)}>−</button><span>{cart[item.id]}</span><button aria-label={"Add one " + item.name} className="secondary" disabled={cart[item.id] >= 20} onClick={() => change(item.id, 1)}>+</button></div>
          </div>)}
          <div className="split"><strong>Total{gstBps ? " incl. GST" : ""}</strong><strong>{money(subtotal + Math.round(subtotal * gstBps / 10000))}</strong></div>
          <form className="stack" onSubmit={checkout}>
            <label>Kitchen notes<textarea name="notes" maxLength={400} /></label>
            <label>Name<input name="name" autoComplete="name" required maxLength={120} /></label>
            <label>Nashik street address<textarea name="address" autoComplete="street-address" required minLength={8} maxLength={300} /></label>
            <label>PIN code<input name="pincode" autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
            <label>Mobile number<input type="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setProof(""); setSent(false); setCode(""); setMessage(""); setError(""); }} disabled={busy} required /></label>
            {!proof && <button className="secondary" type="button" disabled={busy} onClick={() => run(async () => {
              const result = await request("sendCode", { phone });
              setSent(true);
              setMessage(result.demoCode ? "Local demo code: " + result.demoCode : "Verification code sent.");
            })}>{sent ? "Resend code" : "Send verification code"}</button>}
            {sent && !proof && <>
              <label>SMS code<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} /></label>
              <button className="secondary" type="button" disabled={busy} onClick={() => run(async () => {
                setProof((await request("confirmCode", { phone, code })).proof);
                setMessage("Phone verified.");
              })}>Verify phone</button>
            </>}
            {proof && <button type="button" className="secondary" disabled={busy} onClick={() => { setProof(""); setCode(""); setMessage(""); }}>Verify again</button>}
            <button disabled={!proof || busy}>Place delivery order</button>
          </form>
        </>}
        {message && <p className="status" role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </aside>
    </div>
  </div>;
}
