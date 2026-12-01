"use client";
import { useState } from "react";
import { slotLabel } from "@/lib/format";
import { request } from "@/lib/request";

export default function Booking({ today, lastDate }) {
  const [date, setDate] = useState(today);
  const [guests, setGuests] = useState("2");
  const [tableId, setTableId] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  async function find() {
    setResults(null);
    setTableId("");
    const tables = await request("availability", { date, guests: Number(guests) });
    setResults(tables.filter((table) => table.slots.length));
  }
  async function run(operation) {
    setBusy(true);
    setError("");
    try { await operation(); } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  const table = results?.find(({ id }) => id === Number(tableId));
  return <div className="shell page"><section className="narrow stack">
    <h1>Book a table</h1><p className="muted">Choose a one-hour reservation. Times are in India Standard Time.</p>
    {confirmation ? <div className="panel stack" role="status">
      <h2>Reservation confirmed</h2>
      <p>{confirmation.date} · Table {confirmation.tableId} · {slotLabel(confirmation.slotId)} · {confirmation.guests} guest(s)</p>
      <p className="status">Reference {confirmation.id}</p>
      <button onClick={() => { setConfirmation(null); setResults(null); }}>Book another table</button>
    </div> : <>
      <form className="panel stack" onSubmit={(event) => { event.preventDefault(); run(find); }}>
        <label>Date<input type="date" value={date} min={today} max={lastDate} required disabled={busy} onChange={(event) => { setDate(event.target.value); setResults(null); }} /></label>
        <label>Guests<input type="number" min={1} max={20} value={guests} required disabled={busy} onChange={(event) => { setGuests(event.target.value); setResults(null); }} /></label>
        <button disabled={busy}>Find available tables</button>
      </form>
      {results && !results.length && <p role="status">No tables are available for this party size. Try a different date or guest count.</p>}
      {!!results?.length && <form className="panel stack" onSubmit={(event) => {
        event.preventDefault();
        const form = Object.fromEntries(new FormData(event.currentTarget));
        const details = { ...form, date, guests: Number(guests), tableId: Number(tableId), slotId: Number(form.slotId) };
        run(async () => {
          const { id } = await request("book", details);
          setConfirmation({ ...details, id });
        });
      }}>
        <h2>Available tables and times</h2>
        <label>Table<select required value={tableId} onChange={(event) => setTableId(event.target.value)} disabled={busy}>
          <option value="">Choose a table</option>{results.map(({ id, capacity }) => <option value={id} key={id}>Table {id} · {capacity} seats</option>)}
        </select></label>
        <label>Time slot<select name="slotId" key={tableId} required disabled={!table || busy} defaultValue="">
          <option value="">Choose a time</option>{table?.slots.map((slot) => <option key={slot} value={slot}>{slotLabel(slot)}</option>)}
        </select></label>
        <label>Name<input name="name" autoComplete="name" maxLength={120} required /></label>
        <label>Mobile number<input type="tel" name="phone" autoComplete="tel" required /></label>
        <button disabled={busy || !table}>Confirm reservation</button>
      </form>}
      {error && <p className="error" role="alert">{error}</p>}
    </>}
  </section></div>;
}
