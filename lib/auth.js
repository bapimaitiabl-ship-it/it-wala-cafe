import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { verifyPassword } from "./password.mjs";

export const digest = (value) => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");

export const access = {
  manage: ["OWNER", "MANAGER"],
  owner: ["OWNER"],
  cashier: ["OWNER", "CASHIER"],
  kitchen: ["OWNER", "COOK"],
  floor: ["OWNER", "WAITER"],
  invoice: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
};

export async function currentUser() {
  const raw = (await cookies()).get("cafe-session")?.value;
  if (!raw) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: digest(raw) },
    include: { user: { select: { id: true, username: true, name: true, role: true, active: true } } },
  });
  return session && session.expiresAt > new Date() && session.user.active ? session.user : null;
}

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(condition, message) {
  if (!condition) throw new InputError(message);
}
export async function authorize(permission) {
  const user = await currentUser();
  if (!user) throw new InputError("Sign in to continue.", 401);
  if (!access[permission]?.includes(user.role)) throw new InputError("Your role cannot perform this action.", 403);
  return user;
}

export async function throttle(key, max, seconds) {
  const until = Date.now() + seconds * 1000;
  const [{ count }] = await db.$queryRaw`
    INSERT INTO Throttle (key, count, until) VALUES (${key}, 1, ${until})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN until <= ${Date.now()} THEN 1 ELSE count + 1 END,
      until = CASE WHEN until <= ${Date.now()} THEN excluded.until ELSE until END
    RETURNING count`;
  if (count > max) throw new InputError("Too many attempts. Try again later.", 429);
}

export async function login({ username, password }) {
  check(typeof username === "string" && /^[a-z0-9]{1,32}$/.test(username), "Enter your staff username.");
  check(typeof password === "string" && password.length <= 128, "Enter your staff password.");
  await throttle("login:" + digest(username), 10, 900);
  const user = await db.user.findUnique({ where: { username } });
  if (!verifyPassword(password, user?.passwordHash) || !user?.active) {
    throw new InputError("Invalid username or password.", 401);
  }
  const raw = token();
  const expiresAt = new Date(Date.now() + 8 * 3600 * 1000);
  await db.session.create({ data: { tokenHash: digest(raw), userId: user.id, expiresAt } });
  (await cookies()).set("cafe-session", raw, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_LOCAL_COOKIE !== "true",
    expires: expiresAt, path: "/",
  });
}

export async function logout() {
  const jar = await cookies();
  const raw = jar.get("cafe-session")?.value;
  if (raw) await db.session.deleteMany({ where: { tokenHash: digest(raw) } });
  jar.delete("cafe-session");
}
