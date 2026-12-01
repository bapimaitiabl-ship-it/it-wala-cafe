ALTER TABLE "Invoice" ADD COLUMN "sellerName" TEXT NOT NULL DEFAULT 'IT Wala Cafe';
ALTER TABLE "Invoice" ADD COLUMN "serviceCode" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "buyerName" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "buyerAddress" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "buyerGstin" TEXT;
