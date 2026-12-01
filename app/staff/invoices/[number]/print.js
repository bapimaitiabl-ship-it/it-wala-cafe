"use client";
export default function PrintButton({ thermal }) {
  return <button className="print-button" onClick={() => window.print()}>{thermal ? "Print 80 mm receipt" : "Print / Save as A4 PDF"}</button>;
}
