// app/api/users/create/route.ts
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/authGuard";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, { requireBranch: false });
  if ("error" in auth) {
    return NextResponse.json({ message: auth.error }, { status: auth.status });
  }
  const { session, user: actor, tenantId } = auth;
  const body = await req.json();

  if (actor.systemRole !== "ADMIN" && actor.systemRole !== "MANAGER") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  const cleanEmail = body.email?.trim().toLowerCase();
  if (!cleanEmail) {
    return NextResponse.json({ message: "Valid email is required" }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (existing) {
    return NextResponse.json({ message: "User already exists" }, { status: 400 });
  }

  // 🧠 Restrict MANAGER to only create SALESMAN
  if (actor.systemRole === "MANAGER" && body.role !== "SALESMAN") {
    return NextResponse.json({ message: "Managers can only create Salesmen" }, { status: 403 });
  }

  // 🧠 Automatically assign manager’s branch if not passed, and verify tenant ownership
  let branchId = body.branchId ? Number(body.branchId) : actor.branchId;
  if (actor.systemRole === "MANAGER") {
    branchId = actor.branchId;
  }

  if (branchId) {
    const branchRecord = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { tenantId: true },
    });
    if (!branchRecord || (branchRecord.tenantId || "default-tenant") !== tenantId) {
      return NextResponse.json({ message: "Forbidden: Invalid branch for your organization" }, { status: 403 });
    }
  }

  const hashed = await bcrypt.hash(body.password, 10);

  const user = await prisma.user.create({
    data: {
      name: body.name,
      email: cleanEmail,
      password: hashed,
      systemRole: body.role,
      gender: body.gender,
      phone: body.phone,
      address: body.address,
      aadharNumber: body.aadharNumber,
      panNumber: body.panNumber,
      salary: body.salary ? parseFloat(body.salary) : undefined,
      bankAccount: body.bankAccount,
      ifscCode: body.ifscCode,
      branchId: branchId ? Number(branchId) : undefined,
      tenantId,
      createdById: Number(session.user.id),
    },
  });

  // Record Audit Event
  try {
    const { AuditLogService } = await import("@/lib/audit/AuditLogService");
    await AuditLogService.recordBusinessEvent({
      req,
      module: "USERS",
      action: "USERS.USER_CREATED",
      entityType: "USER",
      entityId: String(user.id),
      entityDisplayName: `${user.name} (${user.email})`,
      description: `Created new employee user ${user.name} with role ${user.systemRole}`,
      after: {
        id: user.id,
        name: user.name,
        email: user.email,
        systemRole: user.systemRole,
        branchId: user.branchId,
      },
      context: {
        branchId: Number(branchId),
        userId: Number(session.user.id),
        userNameSnapshot: session.user.name || undefined,
        roleSnapshot: session.user.role || undefined,
      },
    });
  } catch (auditErr) {
    console.error("User create audit failed:", auditErr);
  }

  return NextResponse.json({ message: "User created", user });
}

