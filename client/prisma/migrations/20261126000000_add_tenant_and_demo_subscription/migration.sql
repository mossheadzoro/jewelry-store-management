-- CreateEnum
CREATE TYPE "SubscriptionTier" AS ENUM ('DEMO_TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL_ACTIVE', 'TRIAL_EXPIRED', 'ACTIVE_PAID', 'SUSPENDED', 'CANCELLED');

-- CreateTable
CREATE TABLE "TenantSubscription" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "tier" "SubscriptionTier" NOT NULL DEFAULT 'DEMO_TRIAL',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL_ACTIVE',
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "trialStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trialExpiresAt" TIMESTAMP(3),
    "licensedUntil" TIMESTAMP(3),
    "licenseKey" TEXT,
    "maxBranches" INTEGER NOT NULL DEFAULT 1,
    "maxInvoicesPerDay" INTEGER DEFAULT 10,
    "canExportData" BOOLEAN NOT NULL DEFAULT false,
    "enableRFIDLive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoLead" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "shopName" TEXT NOT NULL,
    "phone" TEXT,
    "source" TEXT NOT NULL DEFAULT 'WEBSITE_BOOK_DEMO',
    "isConvertedToPaid" BOOLEAN NOT NULL DEFAULT false,
    "convertedAt" TIMESTAMP(3),
    "tenantSubscriptionId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TenantSubscription_tenantId_key" ON "TenantSubscription"("tenantId");
CREATE UNIQUE INDEX "TenantSubscription_contactEmail_key" ON "TenantSubscription"("contactEmail");
CREATE UNIQUE INDEX "TenantSubscription_licenseKey_key" ON "TenantSubscription"("licenseKey");
CREATE INDEX "TenantSubscription_tenantId_idx" ON "TenantSubscription"("tenantId");
CREATE INDEX "TenantSubscription_status_idx" ON "TenantSubscription"("status");
CREATE INDEX "TenantSubscription_tier_idx" ON "TenantSubscription"("tier");

CREATE UNIQUE INDEX "DemoLead_email_key" ON "DemoLead"("email");
CREATE UNIQUE INDEX "DemoLead_tenantSubscriptionId_key" ON "DemoLead"("tenantSubscriptionId");
CREATE INDEX "DemoLead_email_idx" ON "DemoLead"("email");

-- Insert Default Production Enterprise Tenant before setting Foreign Keys
INSERT INTO "TenantSubscription" (
    "tenantId", "businessName", "contactEmail", "tier", "status", "isDemo", "maxBranches", "canExportData", "maxInvoicesPerDay", "updatedAt"
) VALUES (
    'default-tenant', 'Jewelry Store Main', 'admin@jewels.com', 'ENTERPRISE', 'ACTIVE_PAID', false, 999, true, NULL, NOW()
) ON CONFLICT ("tenantId") DO NOTHING;

-- AlterTable Branch
ALTER TABLE "Branch" ADD COLUMN "isDemoBranch" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "tenantId" TEXT DEFAULT 'default-tenant';

-- Backfill any existing Branch rows
UPDATE "Branch" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;

-- AlterTable User
ALTER TABLE "User" ADD COLUMN "tenantId" TEXT DEFAULT 'default-tenant';

-- Backfill any existing User rows
UPDATE "User" SET "tenantId" = 'default-tenant' WHERE "tenantId" IS NULL;

-- CreateIndex on Branch and User
CREATE INDEX "Branch_tenantId_idx" ON "Branch"("tenantId");
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantSubscription"("tenantId") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DemoLead" ADD CONSTRAINT "DemoLead_tenantSubscriptionId_fkey" FOREIGN KEY ("tenantSubscriptionId") REFERENCES "TenantSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
