import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { permanentlyPurgeDemoTenant, PurgeResult } from "@/lib/demoPurgeService";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handlePurgeCron(req: NextRequest) {
  try {
    // Verify Vercel Cron Secret if configured
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret) {
      const authHeader = req.headers.get("authorization");
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized cron request" }, { status: 401 });
      }
    }

    const now = new Date();
    const graceDays = parseInt(process.env.DEMO_PURGE_GRACE_DAYS || "3", 10);
    const defaultGraceMs = Math.max(0, graceDays) * 24 * 60 * 60 * 1000;

    // 1. Mark newly expired demo trials as TRIAL_EXPIRED (read-only paywall)
    const newlyExpired = await prisma.tenantSubscription.findMany({
      where: {
        isDemo: true,
        status: "TRIAL_ACTIVE",
        trialExpiresAt: { lt: now },
      },
      select: { id: true, trialExpiresAt: true, purgeScheduledAt: true },
    });

    for (const sub of newlyExpired) {
      await prisma.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          status: "TRIAL_EXPIRED",
          purgeScheduledAt:
            sub.purgeScheduledAt ||
            new Date((sub.trialExpiresAt?.getTime() || now.getTime()) + defaultGraceMs),
        },
      });
    }

    // 2. Permanently purge expired demo tenants past their purgeScheduledAt timestamp (batch max 15/run)
    const dueForPurge = await prisma.tenantSubscription.findMany({
      where: {
        tenantId: { not: "default-tenant" },
        isDemo: true,
        status: { in: ["TRIAL_ACTIVE", "TRIAL_EXPIRED"] },
        purgeScheduledAt: { lte: now },
      },
      select: { tenantId: true },
      take: 15,
      orderBy: { purgeScheduledAt: "asc" },
    });

    const purgeResults: PurgeResult[] = [];
    for (const target of dueForPurge) {
      try {
        const res = await permanentlyPurgeDemoTenant(target.tenantId);
        purgeResults.push(res);
      } catch (err: any) {
        console.error(`Failed to purge demo tenant ${target.tenantId}:`, err);
        purgeResults.push({
          tenantId: target.tenantId,
          businessName: "",
          purged: false,
          reason: err?.message || "Purge transaction failed",
        });
      }
    }

    // 3. Routine Log Hygiene for 1,000-tenant scale (trim TechnicalRequestLog > 30 days in small batches)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const trimmedLogs = await prisma.technicalRequestLog.deleteMany({
      where: { createdAt: { lt: thirtyDaysAgo } },
    });

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      markedExpiredCount: newlyExpired.length,
      purgeAttemptedCount: dueForPurge.length,
      purgedCount: purgeResults.filter((r) => r.purged).length,
      purgeResults,
      trimmedTechnicalLogs: trimmedLogs.count,
    });
  } catch (error: any) {
    console.error("Demo purge cron error:", error);
    return NextResponse.json(
      { error: error.message || "Demo purge cron execution failed" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handlePurgeCron(req);
}

export async function POST(req: NextRequest) {
  return handlePurgeCron(req);
}
