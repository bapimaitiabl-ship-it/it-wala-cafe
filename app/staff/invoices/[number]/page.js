import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { access, currentUser } from "@/lib/auth";
import { invoiceFor } from "@/lib/pos";
import { money } from "@/lib/format";
import PrintButton from "./print";

export default async function Page({ params, searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/staff");
  if (!access.invoice.includes(user.role)) notFound();
  const invoice = await invoiceFor(user, Number((await params).number));
  if (!invoice) notFound();
  const thermal = (await searchParams).format === "thermal";
  const { order } = invoice;
  const cafeName = "IT Wala Cafe, Nashik";
  const taxInvoice = !!invoice.gstin && order.gstBps > 0;
  return <div className={"shell page stack invoice-page " + (thermal ? "thermal-invoice" : "a4-invoice")}>
    <style media="print">{thermal ? "@page { size: auto; margin: 0; }" : "@page { size: A4; margin: 14mm; }"}</style>
    <nav className="row print-button" aria-label="Invoice actions">
      <Link className="text-link" href="/staff/dashboard">Back to dashboard</Link>
      <Link className="button secondary" aria-current={thermal ? "page" : undefined} href="?format=thermal">80 mm receipt</Link>
      <Link className="button secondary" aria-current={thermal ? undefined : "page"} href="?format=a4">A4 invoice</Link>
      <PrintButton thermal={thermal} />
    </nav>
    <article className="panel narrow stack invoice-document">
      <h1>{cafeName}</h1>
      {![cafeName, "IT Wala Cafe"].includes(invoice.sellerName) && <p>{invoice.sellerName}</p>}
      <p>{invoice.sellerAddress}</p>
      <h2>{taxInvoice ? "Tax invoice" : "Payment receipt"} #{invoice.number}</h2>
      <p>{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(invoice.createdAt)} IST<br />Cashier {invoice.cashierName}</p>
      {invoice.gstin && <p>GSTIN {invoice.gstin}<br />Place of supply Maharashtra (27)</p>}
      {invoice.serviceCode && taxInvoice && <p>SAC {invoice.serviceCode} · Reverse charge No</p>}
      {order.type === "TABLE" ? <p>Table {order.tableId}</p> : <p>Home delivery<br />{order.address}, Nashik {order.pincode}</p>}
      {(invoice.buyerName || invoice.buyerAddress || invoice.buyerGstin) && <p>{invoice.buyerName}
        {invoice.buyerAddress && invoice.buyerAddress !== order.address + ", Nashik, Maharashtra (27) " + order.pincode && <><br />{invoice.buyerAddress}</>}
        {invoice.buyerGstin && <><br />Buyer GSTIN {invoice.buyerGstin}</>}
      </p>}
      <table className="pos-table">
        <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Rate</th><th scope="col">Amount</th></tr></thead>
        <tbody>{order.items.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.quantity * item.unitPrice)}</td></tr>)}</tbody>
      </table>
      <p className="split"><span>Subtotal</span><span>{money(order.subtotal)}</span></p>
      <p className="split"><span>CGST ({order.gstBps / 200}%)</span><span>{money(order.cgst)}</span></p>
      <p className="split"><span>SGST ({order.gstBps / 200}%)</span><span>{money(order.sgst)}</span></p>
      <p className="split"><strong>Grand total</strong><strong>{money(order.total)}</strong></p>
      {invoice.payments.map(({ method, amount }) => <p className="split" key={method}><span>Paid by {method}</span><span>{money(amount)}</span></p>)}
      {taxInvoice && <p>Authorised signature ____________________</p>}
    </article>
  </div>;
}
