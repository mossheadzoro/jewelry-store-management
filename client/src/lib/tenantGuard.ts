import { prisma } from "@/lib/prisma";

export type TenantGatedAction =
  | "CREATE_BRANCH"
  | "CREATE_INVOICE"
  | "EXPORT_DATA"
  | "RFID_FEATURE"
  | "GENERAL_WRITE";

export interface TenantCheckResult {
  allowed: boolean;
  reason?: string;
  isExpired?: boolean;
  tenant?: {
    id: number;
    tenantId: string;
    businessName: string;
    contactEmail: string;
    tier: string;
    status: string;
    isDemo: boolean;
    trialExpiresAt: Date | null;
    licensedUntil: Date | null;
    licenseKey: string | null;
    maxBranches: number;
    maxInvoicesPerDay: number | null;
    canExportData: boolean;
    enableRFIDLive: boolean;
  };
}

/**
 * Validates whether a tenant has access to execute a specific action based on their subscription tier and bounds.
 */
export async function checkTenantFeatureAccess(
  tenantId: string = "default-tenant",
  action: TenantGatedAction = "GENERAL_WRITE"
): Promise<TenantCheckResult> {
  const tenant = await prisma.tenantSubscription.findUnique({
    where: { tenantId },
  });

  if (!tenant) {
    // If no tenant is found, fallback to permissive for master tenant or reject for others
    if (tenantId === "default-tenant") {
      return { allowed: true };
    }
    return { allowed: false, reason: "Tenant subscription not found." };
  }

  const now = new Date();

  // 1. Check for Subscription Expiration or Suspension
  if (tenant.status === "SUSPENDED" || tenant.status === "CANCELLED") {
    return {
      allowed: false,
      reason: `Your subscription is currently ${tenant.status.toLowerCase()}. Please contact support to reactivate.`,
      isExpired: true,
      tenant,
    };
  }

  // 2. Check 14-day Demo Trial Expiration
  const isTrialExpired =
    tenant.status === "TRIAL_EXPIRED" ||
    (tenant.isDemo && tenant.trialExpiresAt && now > new Date(tenant.trialExpiresAt));

  if (isTrialExpired) {
    if (tenant.status !== "TRIAL_EXPIRED") {
      // Lazily update status in database
      await prisma.tenantSubscription.update({
        where: { tenantId },
        data: { status: "TRIAL_EXPIRED" },
      }).catch(() => {});
    }

    return {
      allowed: false,
      reason: "Your 14-day demo trial has expired. Please unlock the full version to continue operations.",
      isExpired: true,
      tenant,
    };
  }

  // 3. Paid License Expiration Check (if licensedUntil is set)
  if (!tenant.isDemo && tenant.licensedUntil && now > new Date(tenant.licensedUntil)) {
    return {
      allowed: false,
      reason: "Your annual software license has expired. Please renew your license key.",
      isExpired: true,
      tenant,
    };
  }

  // 4. Action-Specific Limit Gating
  switch (action) {
    case "CREATE_BRANCH": {
      const currentBranchCount = await prisma.branch.count({
        where: { tenantId },
      });
      if (currentBranchCount >= tenant.maxBranches) {
        return {
          allowed: false,
          reason: `Your plan is limited to ${tenant.maxBranches} branch(es). Please upgrade to unlock multi-branch management.`,
          tenant,
        };
      }
      break;
    }

    case "CREATE_INVOICE": {
      if (tenant.maxInvoicesPerDay !== null && tenant.maxInvoicesPerDay > 0) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        const todayInvoiceCount = await prisma.invoice.count({
          where: {
            branch: { tenantId },
            createdAt: { gte: startOfDay },
          },
        });

        if (todayInvoiceCount >= tenant.maxInvoicesPerDay) {
          return {
            allowed: false,
            reason: `Daily demo invoice limit reached (${tenant.maxInvoicesPerDay}/day). Upgrade to issue unlimited invoices.`,
            tenant,
          };
        }
      }
      break;
    }

    case "EXPORT_DATA": {
      if (!tenant.canExportData) {
        return {
          allowed: false,
          reason: "Bulk data export (Excel/GST) is disabled in Demo Trial mode. Upgrade to unlock data export.",
          tenant,
        };
      }
      break;
    }

    case "RFID_FEATURE": {
      if (!tenant.enableRFIDLive) {
        return {
          allowed: false,
          reason: "RFID tracking features are not available on your current plan.",
          tenant,
        };
      }
      break;
    }

    case "GENERAL_WRITE":
    default:
      break;
  }

  return { allowed: true, tenant };
}

/**
 * Returns formatted trial countdown stats for display in UI header banners.
 */
export function getTrialDaysRemaining(trialExpiresAt: Date | string | null): number {
  if (!trialExpiresAt) return 0;
  const expiry = new Date(trialExpiresAt);
  const diffTime = expiry.getTime() - Date.now();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}
