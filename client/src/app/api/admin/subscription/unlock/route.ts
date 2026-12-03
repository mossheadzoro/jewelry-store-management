import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";
import { sendLicenseUnlockedEmail } from "@/lib/emailService";

export async function POST(req: Request) {
  try {
    // 1. Authorization: Allow Super Admin session OR server-to-server ADMIN_SECRET_KEY
    const adminKey = req.headers.get("x-admin-key");
    const configuredSecret = process.env.NEXTAUTH_SECRET || "moual-super-secret-key";

    let authorized = false;

    if (adminKey && adminKey === configuredSecret) {
      authorized = true;
    } else {
      const auth = await requireAuth(req, { requireBranch: false });
      // Only Master-Tenant (default-tenant) Admins can unlock subscriptions from browser sessions
      if (!("error" in auth) && auth.user?.systemRole === "ADMIN" && auth.tenantId === "default-tenant") {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Only authorized administrators can activate licenses." },
        { status: 403 }
      );
    }

    // 2. Parse payload
    const body = await req.json();
    const {
      contactEmail,
      tenantId,
      tier = "PROFESSIONAL",
      maxBranches = 5,
      licensedUntilMonths = 12,
      purgeMockData = false,
    } = body;

    if (!contactEmail && !tenantId) {
      return NextResponse.json(
        { error: "Either contactEmail or tenantId is required to unlock a subscription." },
        { status: 400 }
      );
    }

    // 3. Find Subscription
    const subscription = await prisma.tenantSubscription.findFirst({
      where: contactEmail ? { contactEmail: contactEmail.trim().toLowerCase() } : { tenantId },
      include: { branches: true, users: true },
    });

    if (!subscription) {
      return NextResponse.json(
        { error: "No subscription found matching the provided criteria." },
        { status: 404 }
      );
    }

    // 4. Calculate License Bounds
    const licensedUntil = new Date();
    licensedUntil.setMonth(licensedUntil.getMonth() + Number(licensedUntilMonths));

    const licenseKey = `ERP-JEWEL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // 5. Execute Upgrade Transaction
    const updated = await prisma.$transaction(async (tx) => {
      // (a) Upgrade TenantSubscription
      const updatedSub = await tx.tenantSubscription.update({
        where: { id: subscription.id },
        data: {
          tier: tier as any,
          status: "ACTIVE_PAID",
          isDemo: false,
          trialExpiresAt: null,
          purgeScheduledAt: null,
          licensedUntil,
          licenseKey,
          maxBranches: Number(maxBranches),
          canExportData: true,
          maxInvoicesPerDay: null, // Unlimited
        },
      });

      // (b) Mark branches as live non-demo
      await tx.branch.updateMany({
        where: { tenantId: subscription.tenantId },
        data: { isDemoBranch: false },
      });

      // (c) Optional Mock Data Purge (if user requests a completely clean production start)
      if (purgeMockData) {
        const demoBranchIds = subscription.branches.map((b) => b.id);
        if (demoBranchIds.length > 0) {
          // Unassign & delete sample RFID tags
          await tx.rFIDTag.deleteMany({
            where: { branchId: { in: demoBranchIds } },
          });
          // Delete product items
          await tx.productItem.deleteMany({
            where: { branchId: { in: demoBranchIds } },
          });
        }
      }

      // (d) Update DemoLead if converted
      await tx.demoLead.updateMany({
        where: { tenantSubscriptionId: subscription.id },
        data: {
          isConvertedToPaid: true,
          convertedAt: new Date(),
        },
      });

      return updatedSub;
    }, { maxWait: 15000, timeout: 30000 });

    // 6. Send License Certificate Email (async non-blocking)
    const recipientUser = subscription.users[0];
    sendLicenseUnlockedEmail({
      toEmail: subscription.contactEmail,
      recipientName: recipientUser?.name || subscription.businessName,
      shopName: subscription.businessName,
      licenseKey,
      tier,
      licensedUntil,
    }).catch((err) => console.error("License email dispatch failed:", err));

    return NextResponse.json({
      success: true,
      message: `Subscription for ${subscription.businessName} successfully upgraded to ${tier} (Full Unlocked Version).`,
      data: {
        tenantId: updated.tenantId,
        businessName: updated.businessName,
        tier: updated.tier,
        status: updated.status,
        isDemo: updated.isDemo,
        licenseKey: updated.licenseKey,
        licensedUntil: updated.licensedUntil,
        maxBranches: updated.maxBranches,
        canExportData: updated.canExportData,
        unlimitedInvoices: true,
      },
    });
  } catch (error: any) {
    console.error("License unlock error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to unlock license." },
      { status: 500 }
    );
  }
}
