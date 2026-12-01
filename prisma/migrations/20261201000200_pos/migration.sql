ALTER TABLE "Order" ADD COLUMN "notes" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "cashierName" TEXT;
CREATE INDEX "Invoice_createdAt_idx" ON "Invoice"("createdAt");
CREATE TABLE "InvoicePayment" (
    "invoiceNumber" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "amount" INTEGER NOT NULL CHECK ("amount" > 0),
    PRIMARY KEY ("invoiceNumber", "method"),
    CONSTRAINT "InvoicePayment_invoiceNumber_fkey" FOREIGN KEY ("invoiceNumber") REFERENCES "Invoice" ("number") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "InvoicePayment" ("invoiceNumber", "method", "amount")
SELECT i."number", i."method", o."total" FROM "Invoice" i JOIN "Order" o ON o."id" = i."orderId" WHERE o."total" > 0;
UPDATE "Invoice" SET "cashierName" = (SELECT "name" FROM "User" WHERE "User"."id" = "Invoice"."cashierId");
