import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { checkTenantFeatureAccess, TenantGatedAction } from "@/lib/tenantGuard";

export async function requireAuth(
  req: Request,
  options?: {
    module?: string;
    requireBranch?: boolean;
    tenantAction?: TenantGatedAction;
  }
) {
  const session = await getServerSession(authOptions);
  
  if (!session?.user?.id) {
    return { error: "Unauthorized", status: 401 };
  }

  const userId = parseInt(session.user.id, 10);
  
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: true,
      userBranches: true,
      tenant: true,
    }
  });

  if (!user) {
    return { error: "User not found", status: 404 };
  }

  // 0. Tenant Subscription & Trial Expiration Validation
  const tenantId = user.tenantId || "default-tenant";
  const actionToCheck: TenantGatedAction | undefined =
    options?.tenantAction || (req.method !== "GET" ? "GENERAL_WRITE" : undefined);

  if (actionToCheck) {
    const tenantCheck = await checkTenantFeatureAccess(tenantId, actionToCheck);
    if (!tenantCheck.allowed) {
      return {
        error: tenantCheck.reason || "Action restricted by subscription",
        status: 403,
        isExpired: tenantCheck.isExpired || false,
      };
    }
  }

  // 1. Branch Validation
  let branchId: number | undefined;
  
  if (options?.requireBranch !== false) {
    // Try to get branchId from URL params or JSON body if it's a POST/PUT
    const url = new URL(req.url);
    const branchIdStr = url.searchParams.get("branchId");
    
    if (branchIdStr) {
      branchId = parseInt(branchIdStr, 10);
    } else if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
      try {
        // Clone request so we don't consume the body for the actual route handler
        const reqClone = req.clone();
        const body = await reqClone.json();
        if (body.branchId) branchId = parseInt(body.branchId, 10);
      } catch (e) {
        // Ignore parse errors
      }
    }

    // Fallback to user's default branch if they only have one
    if (!branchId && session.user.branchId) {
       branchId = parseInt(session.user.branchId, 10);
    }

    if (!branchId && options?.requireBranch === true) {
      return { error: "Branch ID is required", status: 400 };
    }

    // Ensure the branch belongs to the user's tenant (applies to ALL roles including ADMIN)
    if (branchId) {
      const branchRecord = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { id: true, tenantId: true },
      });

      if (!branchRecord || (branchRecord.tenantId || "default-tenant") !== tenantId) {
        return { error: "Forbidden: Branch does not belong to your organization", status: 403 };
      }

      if (user.systemRole !== "ADMIN") {
        const allowedBranchIds = [
          user.branchId,
          ...user.userBranches.map(ub => ub.branchId)
        ].filter(Boolean);

        if (!allowedBranchIds.includes(branchId)) {
          return { error: "Forbidden: You do not have access to this branch", status: 403 };
        }
      }
    }
  }

  // 2. Role / Permission Validation
  if (options?.module && user.systemRole !== "ADMIN") {
    // Determine the action based on HTTP method
    let action = "view";
    if (req.method === "POST") action = "create";
    if (req.method === "PUT" || req.method === "PATCH") action = "edit";
    if (req.method === "DELETE") action = "delete";

    // Support wildcard permissions (e.g. {"*": true} from seeded Admin roles)
    const perms = user.role?.permissions as any;
    const hasWildcard = perms && !Array.isArray(perms) && typeof perms === "object" && perms["*"] === true;

    if (!hasWildcard) {
      let hasPermission = false;
      const permissionsList = Array.isArray(user.role?.permissions) ? user.role!.permissions as any[] : [];
      
      if (permissionsList.length > 0) {
        hasPermission = permissionsList.some(
          (p: any) => p.module === options.module && p.action === action
        );
      } else if (perms && typeof perms === "object") {
        // Handle seeded permissions format (e.g., { "Inventory": ["VIEW_STOCK", "ADD_STOCK"] })
        const moduleKey = Object.keys(perms).find(k => k.toUpperCase() === options.module?.toUpperCase());
        if (moduleKey) {
          const modulePerms = perms[moduleKey];
          if (Array.isArray(modulePerms)) {
             if (action === "view") hasPermission = modulePerms.some(p => p.includes("VIEW"));
             else if (action === "create") hasPermission = modulePerms.some(p => p.includes("ADD") || p.includes("CREATE"));
             else if (action === "edit") hasPermission = modulePerms.some(p => p.includes("EDIT") || p.includes("UPDATE") || p.includes("MODIFY") || p.includes("CHANGE"));
             else if (action === "delete") hasPermission = modulePerms.some(p => p.includes("DELETE") || p.includes("REMOVE"));
          }
        }
      }

      if (!hasPermission) {
        return { error: `Forbidden: Missing ${action} permission for ${options.module}`, status: 403 };
      }
    }
  }

  return { session, user, branchId, tenantId, tenant: user.tenant };
}

/**
 * Helper to fetch all branch IDs belonging to a tenant.
 */
export async function getTenantBranchIds(tenantId: string): Promise<number[]> {
  const branches = await prisma.branch.findMany({
    where: { tenantId },
    select: { id: true },
  });
  return branches.map((b) => b.id);
}

