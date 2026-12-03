import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth(req, { requireBranch: false });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;

    const karigar = await prisma.karigar.findFirst({
      where: { id, tenantId: auth.tenantId },
      include: {
        jobs: {
          orderBy: { createdAt: "desc" },
          include: { jewelleryItems: true },
        },
        KarigarHeldMetal: true,
      },
    });


    if (!karigar) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ karigar });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch karigar" },
      { status: 500 }
    );
  }
}
