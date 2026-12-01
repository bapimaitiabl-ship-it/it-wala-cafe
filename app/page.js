import Link from "next/link";
import { CalendarDays, Clock3, MapPin, Truck } from "lucide-react";
import { cafeAddress } from "@/lib/format";

export default function Home() {
  return <div className="shell">
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">NASHIK, MAHARASHTRA</p>
        <h1>IT Wala<br />Cafe<span>.</span></h1>
        <p className="lede">Slow coffee, hot toasties, and a table for good company.</p>
        <div className="row"><Link className="button" href="/menu">View Menu</Link><Link className="button secondary" href="/booking"><CalendarDays size={18} /> Book a Table</Link></div>
      </div>
      <figure className="hero-photo" aria-label="Latte in a dark ceramic cup on a wooden table" role="img" />
    </section>
    <section className="visit-grid" aria-label="Plan your visit">
      <div className="visit"><MapPin /><div><h2>Find us</h2><p>{cafeAddress()}</p></div></div>
      <div className="visit"><Clock3 /><div><h2>Opening hours</h2><p>Daily · 10:00 AM – 11:00 PM</p></div></div>
      <div className="visit"><Truck /><div><h2>Nashik delivery</h2><Link href="/menu#cart">Order Delivery</Link></div></div>
    </section>
  </div>;
}
