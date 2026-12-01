"use client";

import { useState } from "react";
import { label, money } from "@/lib/format";
import { request } from "@/lib/request";

const periods = ["daily", "weekly", "monthly"];
const channels = [["TABLE", "Dine-in"], ["DELIVERY", "Home delivery"]];
const rupees = (paise) => (paise / 100).toFixed(2);

function exportCsv(report) {
  const rows = [
    ["Report period", report.period, report.from, report.through],
    ["Sales channel", "Bills", "Collected (INR)"],
    ...channels.map(([key, name]) => [name, report.sales[key].bills, rupees(report.sales[key].total)]),
    ["GST summary", "Taxable value (INR)", "CGST (INR)", "SGST (INR)"],
    ["GST", rupees(report.tax.taxable), rupees(report.tax.cgst), rupees(report.tax.sgst)],
    ["Payment method", "Collected (INR)"],
    ...Object.entries(report.tenders).map(([method, value]) => [method, rupees(value)]),
    ["Staff", "Role", "Orders taken", "Bills closed"],
    ...report.staff.map(({ name, role, orders, bills }) => [name, label(role), orders, bills]),
    ["Menu item", "Units sold", "Net sales (INR)"],
    ...report.items.map(({ name, units, value }) => [name, units, rupees(value)]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    const cell = String(value);
    const safe = /^\s*[=+\-@\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "cafe-sales-" + report.from + "-to-" + report.through + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReportTable({ columns, rows, empty }) {
  return <div className="table-scroll"><table className="pos-table">
    <thead><tr>{columns.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}</tr>)}
      {!rows.length && <tr><td colSpan={columns.length}>{empty}</td></tr>}
    </tbody>
  </table></div>;
}

export default function Reports({ initial, date }) {
  const [customReport, setCustomReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const report = customReport ?? initial;
  return <section className="panel stack">
    <div className="split"><h2>Sales reports</h2><button type="button" className="secondary" onClick={() => exportCsv(report)}>Export CSV for Excel</button></div>
    <form className="row" onSubmit={async (event) => {
      event.preventDefault();
      const filters = Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true);
      setError("");
      try { setCustomReport(await request("reports", filters)); }
      catch (failure) { setError(failure.message); }
      finally { setBusy(false); }
    }}>
      <label>Period<select name="period">{periods.map((period) => <option key={period} value={period}>{label(period)}</option>)}</select></label>
      <label>Report date<input required name="date" type="date" defaultValue={date} /></label>
      <button disabled={busy}>{busy ? "Loading…" : "Run report"}</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <p className="muted" aria-live="polite">{label(report.period)} · {report.from} to {report.through} · IST</p>
    <ReportTable columns={["Sales channel", "Bills", "Collected"]} rows={[
      ...channels.map(([id, name]) => ({ id, cells: [name, report.sales[id].bills, money(report.sales[id].total)] })),
      { id: "total", cells: ["Total", report.sales.TABLE.bills + report.sales.DELIVERY.bills, money(report.sales.TABLE.total + report.sales.DELIVERY.total)] },
    ]} />
    <h3>GST tax summary</h3>
    <ReportTable columns={["Taxable value", "CGST collected", "SGST collected"]} rows={[{ id: "gst", cells: [money(report.tax.taxable), money(report.tax.cgst), money(report.tax.sgst)] }]} />
    <h3>Payments collected</h3>
    <div className="row">{Object.entries(report.tenders).map(([method, value]) => <span key={method}>{method} {money(value)}</span>)}</div>
    <h3>Staff performance</h3>
    <ReportTable columns={["Name", "Role", "Orders taken", "Bills closed"]} rows={report.staff.map(({ id, name, role, orders, bills }) => ({ id, cells: [name, label(role), orders, bills] }))} empty="No staff records." />
    <h3>Top-selling menu items</h3>
    <ReportTable columns={["Item", "Units sold", "Net sales"]} rows={report.items.map(({ id, name, units, value }) => ({ id, cells: [name, units, money(value)] }))} empty="No paid items in this period." />
  </section>;
}
