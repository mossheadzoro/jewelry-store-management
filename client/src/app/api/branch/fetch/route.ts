import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, { requireBranch: false });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, tenantId } = auth;
    const where: any = { tenantId };

    // Non-admins only see branches assigned to them
    if (user.systemRole !== "ADMIN") {
      const allowedBranchIds = [
        user.branchId,
        ...user.userBranches.map((ub) => ub.branchId),
      ].filter((id): id is number => Boolean(id));
      where.id = { in: allowedBranchIds };
    }

    const branches = await prisma.branch.findMany({
      where,
      orderBy: { id: "asc" },
    });

    return NextResponse.json(branches);
  } catch (err) {
    console.error("Error fetching branches:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
