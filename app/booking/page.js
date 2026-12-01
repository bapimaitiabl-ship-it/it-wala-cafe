import Booking from "./booking";
import { localDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export default function Page() {
  return <Booking today={localDate()} lastDate={localDate(new Date(Date.now() + 90 * 86400000))} />;
}
