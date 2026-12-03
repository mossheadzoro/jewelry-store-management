import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";
import { Prisma } from "@/generated/client";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req, {
      requireBranch: false,
      tenantAction: "CREATE_BRANCH",
    });

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error, isExpired: auth.isExpired },
        { status: auth.status }
      );
    }

    if (auth.user.systemRole !== "ADMIN") {
      return NextResponse.json(
        { error: "Unauthorized: Only administrators can create branches." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      name, address, city, state,
      pincode, country, phone, email,
    } = body;

    if (!name || !email) {
      return NextResponse.json(
        { error: "Branch name and email are required" },
        { status: 400 }
      );
    }

    const newBranch = await prisma.branch.create({
      data: {
        name: name.trim(),
        address: address || "",
        city: city || "",
        state: state || "",
        pincode: pincode || "",
        country: country || "India",
        phone: phone || "",
        email: email.trim().toLowerCase(),
        tenantId: auth.tenantId,
        isDemoBranch: Boolean(auth.tenant?.isDemo),
        settings: {
          create: {},
        },
      },
    });

    return NextResponse.json(newBranch, { status: 201 });
  } catch (err: any) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "A branch with this name or email already exists in your organization." },
        { status: 409 }
      );
    }
    console.error("Error creating branch:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
