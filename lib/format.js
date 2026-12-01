export const money = (paise) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
export const label = (value) => value.toLowerCase().split("_").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
export const localDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export const slotTime = (hour) => (hour % 12 || 12) + ":00 " + (hour < 12 ? "AM" : "PM");
export const slotLabel = (hour) => slotTime(hour) + " – " + slotTime(hour + 1);
export const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
export const cafeAddress = () => process.env.CAFE_ADDRESS || "Nashik, Maharashtra, India";
export function gstSplit(gst) {
  const cgst = Math.floor(gst / 2);
  return { cgst, sgst: gst - cgst };
}
