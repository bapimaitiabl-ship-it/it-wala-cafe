import { db } from "@/lib/db";
import Menu from "./menu";

export const dynamic = "force-dynamic";
export default async function Page() {
  const [items, settings] = await Promise.all([
    db.menuItem.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.settings.findUnique({ where: { id: 1 } }),
  ]);
  return <Menu items={items} gstBps={settings?.gstBps ?? 0} />;
}
