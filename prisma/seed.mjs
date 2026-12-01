import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { hashPassword } from "../lib/password.mjs";

const db = new PrismaClient();
const file = ".local-staff.json";
const roster = [
  ["owner", "OWNER"], ["manager", "MANAGER"], ["cashier", "CASHIER"],
  ...Array.from({ length: 3 }, (_, i) => ["cook" + (i + 1), "COOK"]),
  ...Array.from({ length: 5 }, (_, i) => ["waiter" + (i + 1), "WAITER"]),
];

try {
  if (!existsSync(file)) {
    if (await db.user.count()) throw new Error("Existing staff found. Recover credentials through your administrator.");
    const credentials = roster.map(([username, role]) => ({
      username, role, password: randomBytes(18).toString("base64url"),
    }));
    writeFileSync(file, JSON.stringify(credentials, null, 2), { flag: "wx", mode: 0o600 });
  }
  for (const { username, role, password } of JSON.parse(readFileSync(file, "utf8"))) {
    await db.user.upsert({ where: { username }, update: {}, create: {
      username, role, name: username, passwordHash: hashPassword(password),
    } });
  }

  const menu = [
    ["Filter Coffee", "Slow-dripped South Indian coffee with frothy milk.", "COFFEE", 95, true],
    ["Iced Mocha", "Espresso, cocoa and chilled milk over ice.", "COFFEE", 165, true],
    ["Kokum Fizz", "Tart kokum with lime and sparkling soda.", "BEVERAGES", 120, true],
    ["Masala Fries", "Crisp fries tossed with chilli and house spices.", "SNACKS", 140, true],
    ["Paneer Tikka Toastie", "Tandoori paneer, mint chutney and melted cheese.", "SNACKS", 190, true],
    ["Butter Chicken Rice Bowl", "Creamy tomato gravy, tender chicken and jeera rice.", "MAIN_COURSE", 290, false],
    ["Paneer & Jeera Rice Bowl", "Spiced paneer in tomato gravy with jeera rice.", "MAIN_COURSE", 250, true],
    ["Toastie & Cold Coffee", "Paneer tikka toastie paired with house cold coffee.", "COMBOS", 295, true],
  ];
  for (const [name, description, category, rupees, vegetarian] of menu) {
    await db.menuItem.upsert({ where: { name }, update: {}, create: {
      name, description, category, price: rupees * 100, vegetarian,
    } });
  }
  for (const [i, capacity] of [2, 2, 4, 4, 6, 8].entries()) {
    const id = i + 1;
    await db.cafeTable.upsert({ where: { id }, update: {}, create: { id, capacity } });
  }
  for (let id = 10; id < 23; id++) {
    await db.timeSlot.upsert({ where: { id }, update: {}, create: { id } });
  }
  await db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  console.log("Staff credentials are in .local-staff.json.");
} finally {
  await db.$disconnect();
}
