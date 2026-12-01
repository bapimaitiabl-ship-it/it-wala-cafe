import Link from "next/link";
import { Coffee, ShoppingBag } from "lucide-react";
import "./style.css";

export const metadata = { title: "IT Wala Cafe | Nashik", description: "Explore the cafe menu, book a table, or order delivery in Nashik." };
export default function Layout({ children }) {
  return <html lang="en"><body>
    <header><nav className="shell nav" aria-label="Main navigation">
      <Link className="brand" href="/"><Coffee size={25} aria-hidden /> IT Wala Cafe</Link>
      <div className="navlinks"><Link href="/menu">Menu</Link><Link href="/booking">Reservations</Link><Link href="/track">Track order</Link><Link className="cart-link" href="/menu#cart"><ShoppingBag size={17} aria-hidden /> Cart</Link></div>
    </nav></header>
    <main>{children}</main>
    <footer className="shell footer"><span>IT Wala Cafe · Nashik, Maharashtra</span><Link href="/staff">Staff sign in</Link></footer>
  </body></html>;
}
