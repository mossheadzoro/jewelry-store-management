import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { requireBranch: false });
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const users = await prisma.user.findMany({
      where: { tenantId: auth.tenantId },
      select: {
        id: true,
        name: true,
        role: true,
      },
      orderBy: { name: "asc" },
      take: 100,
    });
    return NextResponse.json(users);
  } catch (error: any) {
    console.error("Failed to list users:", error);
    return NextResponse.json({ error: "Failed to list users" }, { status: 500 });
  }
}
