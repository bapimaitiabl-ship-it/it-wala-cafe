import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password, stored) {
  const [salt, digest] = (stored || "0000000000000000:" + "00".repeat(64)).split(":");
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, "hex"));
}
