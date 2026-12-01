import { PrismaClient } from "@prisma/client";

export const db = globalThis.cafePrisma || new PrismaClient();
if (process.env.NODE_ENV !== "production") globalThis.cafePrisma = db;
