import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, { requireBranch: false });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const karigars = await prisma.karigar.findMany({
      where: {
        tenantId: auth.tenantId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        department: true,
        phoneNumber: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    return NextResponse.json(karigars);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Failed to fetch karigars" },
      { status: 500 }
    );
  }
}
