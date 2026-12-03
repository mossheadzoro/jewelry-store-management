import { NextResponse } from "next/dist/server/web/spec-extension/response";
import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/authGuard";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, { requireBranch: false });
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const resolvedParams = await params;
  const id = Number(resolvedParams.id);

  if (!id) {
    return NextResponse.json({ error: "Branch ID is required" }, { status: 400 });
  }

  try {
    const branch = await prisma.branch.findUnique({
      where: { id },
    });

    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    if ((branch.tenantId || "default-tenant") !== auth.tenantId) {
      return NextResponse.json({ error: "Forbidden: Cross-tenant access denied" }, { status: 403 });
    }

    return NextResponse.json(branch);
  } catch (err) {
    console.error("Error fetching branch:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
