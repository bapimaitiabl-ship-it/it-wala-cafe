import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Login from "./login";

export default async function Page() {
  if (await currentUser()) redirect("/staff/dashboard");
  return <div className="shell page"><section className="narrow stack"><h1>Staff sign in</h1><Login /></section></div>;
}
