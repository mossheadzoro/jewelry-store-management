-- DropIndex
DROP INDEX "Branch_email_key";

-- DropIndex
DROP INDEX "Branch_name_key";

-- DropIndex
DROP INDEX "BullionSupplier_code_key";

-- DropIndex
DROP INDEX "Customer_aadhar_key";

-- DropIndex
DROP INDEX "Customer_email_key";

-- DropIndex
DROP INDEX "Customer_gstin_key";

-- DropIndex
DROP INDEX "Customer_mobile_key";

-- DropIndex
DROP INDEX "Customer_pan_key";

-- DropIndex
DROP INDEX "DraftInvoice_draftNumber_key";

-- DropIndex
DROP INDEX "Invoice_invoiceNumber_key";

-- DropIndex
DROP INDEX "Karigar_phoneNumber_key";

-- DropIndex
DROP INDEX "Order_orderNumber_key";

-- DropIndex
DROP INDEX "ProductItem_barcode_key";

-- DropIndex
DROP INDEX "ProductItem_huidNumber_key";

-- DropIndex
DROP INDEX "ProductItem_productCode_key";

-- DropIndex
DROP INDEX "Role_name_key";

-- DropIndex
DROP INDEX "TagDefinition_name_key";

-- DropIndex
DROP INDEX "Wholesaler_code_key";

-- DropIndex
DROP INDEX "Wholesaler_phone_key";

-- AlterTable
ALTER TABLE "BullionSupplier" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "Karigar" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "Role" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "TagDefinition" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- AlterTable
ALTER TABLE "TenantSubscription" ADD COLUMN     "purgeScheduledAt" TIMESTAMP(3),
ADD COLUMN     "purgedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Wholesaler" ADD COLUMN     "tenantId" TEXT DEFAULT 'default-tenant';

-- Backfill existing records cleanly before enforcing foreign keys & unique constraints
UPDATE "Wholesaler" w SET "tenantId" = COALESCE(b."tenantId", 'default-tenant') FROM "Branch" b WHERE w."branchId" = b."id" AND w."tenantId" IS NULL;
UPDATE "BullionSupplier" s SET "tenantId" = COALESCE(b."tenantId", 'default-tenant') FROM "Branch" b WHERE s."branchId" = b."id" AND s."tenantId" IS NULL;
UPDATE "TagDefinition" t SET "tenantId" = COALESCE(b."tenantId", 'default-tenant') FROM "Branch" b WHERE t."branchId" = b."id" AND t."tenantId" IS NULL;

UPDATE "Customer" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "Karigar" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "Wholesaler" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "BullionSupplier" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "CompanySettings" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "TagDefinition" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;
UPDATE "Role" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;

-- Backfill purgeScheduledAt for existing demo trials (trialExpiresAt + 3 days grace window)
UPDATE "TenantSubscription"
SET "purgeScheduledAt" = "trialExpiresAt" + INTERVAL '3 days'
WHERE "isDemo" = true AND "trialExpiresAt" IS NOT NULL AND "purgeScheduledAt" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Branch_tenantId_name_key" ON "Branch"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_tenantId_email_key" ON "Branch"("tenantId", "email");

-- CreateIndex
CREATE INDEX "BullionSupplier_tenantId_idx" ON "BullionSupplier"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "BullionSupplier_tenantId_code_key" ON "BullionSupplier"("tenantId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "CompanySettings_tenantId_key" ON "CompanySettings"("tenantId");

-- CreateIndex
CREATE INDEX "Customer_tenantId_idx" ON "Customer"("tenantId");

-- CreateIndex
CREATE INDEX "Customer_tenantId_createdAt_idx" ON "Customer"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_tenantId_name_idx" ON "Customer"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_mobile_key" ON "Customer"("tenantId", "mobile");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_email_key" ON "Customer"("tenantId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_pan_key" ON "Customer"("tenantId", "pan");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_gstin_key" ON "Customer"("tenantId", "gstin");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_aadhar_key" ON "Customer"("tenantId", "aadhar");

-- CreateIndex
CREATE INDEX "DraftInvoice_branchId_idx" ON "DraftInvoice"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "DraftInvoice_branchId_draftNumber_key" ON "DraftInvoice"("branchId", "draftNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_branchId_invoiceNumber_key" ON "Invoice"("branchId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "Karigar_tenantId_idx" ON "Karigar"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Karigar_tenantId_phoneNumber_key" ON "Karigar"("tenantId", "phoneNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Order_branchId_orderNumber_key" ON "Order"("branchId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ProductItem_branchId_barcode_key" ON "ProductItem"("branchId", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "ProductItem_branchId_productCode_key" ON "ProductItem"("branchId", "productCode");

-- CreateIndex
CREATE UNIQUE INDEX "ProductItem_branchId_huidNumber_key" ON "ProductItem"("branchId", "huidNumber");

-- CreateIndex
CREATE INDEX "Role_tenantId_idx" ON "Role"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Role_tenantId_name_key" ON "Role"("tenantId", "name");

-- CreateIndex
CREATE INDEX "TagDefinition_tenantId_idx" ON "TagDefinition"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TagDefinition_tenantId_name_key" ON "TagDefinition"("tenantId", "name");

-- CreateIndex
CREATE INDEX "TenantSubscription_isDemo_status_purgeScheduledAt_idx" ON "TenantSubscription"("isDemo", "status", "purgeScheduledAt");

-- CreateIndex
CREATE INDEX "Wholesaler_tenantId_branchId_idx" ON "Wholesaler"("tenantId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX "Wholesaler_tenantId_code_key" ON "Wholesaler"("tenantId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Wholesaler_tenantId_phone_key" ON "Wholesaler"("tenantId", "phone");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Karigar" ADD CONSTRAINT "Karigar_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wholesaler" ADD CONSTRAINT "Wholesaler_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySettings" ADD CONSTRAINT "CompanySettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TagDefinition" ADD CONSTRAINT "TagDefinition_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BullionSupplier" ADD CONSTRAINT "BullionSupplier_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;
