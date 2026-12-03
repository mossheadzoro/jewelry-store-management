// ============================================================================
// Permission Scope — RBAC-based search permission resolver
// ============================================================================
//
// ADMIN      → ALL branches, ALL entities (global default)
// MANAGER    → Assigned branches only, ALL entities within those branches
// SALESMAN   → Own branch, Products + Customers + Invoices only
// VIEWER     → Assigned branches, read-only entities per role.permissions
// ============================================================================

import {
  SearchPermissionScope,
  SearchEntityType,
  SystemRoleType,
  ALL_ENTITIES,
  STAGE_1_ENTITIES,
} from '@/lib/types/search';

interface UserContext {
  userId: number;
  tenantId: string;
  tenantBranchIds: number[];
  systemRole: SystemRoleType;
  branchId: number | null;
  assignedBranchIds: number[];   // From UserBranch table
  rolePermissions?: any;         // From Role.permissions JSON
}

// Entities that salesman can access
const SALESMAN_ENTITIES: SearchEntityType[] = [
  'product',
  'customer',
  'invoice',
];

// Module to entity mapping for viewer permissions
const MODULE_ENTITY_MAP: Record<string, SearchEntityType> = {
  customer: 'customer',
  customers: 'customer',
  inventory: 'product',
  products: 'product',
  billing: 'invoice',
  invoices: 'invoice',
  sales: 'invoice',
  orders: 'order',
  orderBook: 'order',
  bookings: 'booking',
  karigar: 'karigar',
  wholesaler: 'wholesaler',
  schemes: 'scheme',
};

export function resolvePermissionScope(
  user: UserContext,
  requestedScope?: 'all' | number,
): SearchPermissionScope {
  const { systemRole, userId, tenantId, tenantBranchIds, branchId, assignedBranchIds, rolePermissions } = user;

  switch (systemRole) {
    case 'ADMIN':
      return resolveAdminScope(tenantId, tenantBranchIds, requestedScope);
    case 'MANAGER':
      return resolveManagerScope(tenantId, tenantBranchIds, branchId, assignedBranchIds);
    case 'SALESMAN':
      return resolveSalesmanScope(tenantId, tenantBranchIds, userId, branchId);
    case 'VIEWER':
      return resolveViewerScope(tenantId, tenantBranchIds, branchId, assignedBranchIds, rolePermissions);
    default:
      // Fallback: no access
      return {
        allowedEntities: [],
        tenantId,
        branchIds: [-1],
        isGlobal: false,
      };
  }
}

function resolveAdminScope(
  tenantId: string,
  tenantBranchIds: number[],
  requestedScope?: 'all' | number,
): SearchPermissionScope {
  // Admin searches across all branches WITHIN their own tenant only.
  if (requestedScope && requestedScope !== 'all') {
    const allowed = tenantBranchIds.includes(requestedScope as number) ? [requestedScope as number] : [-1];
    return {
      allowedEntities: ALL_ENTITIES,
      tenantId,
      branchIds: allowed,
      isGlobal: false,
    };
  }

  return {
    allowedEntities: ALL_ENTITIES,
    tenantId,
    branchIds: tenantBranchIds.length > 0 ? tenantBranchIds : [-1],
    isGlobal: true,
  };
}

function resolveManagerScope(
  tenantId: string,
  tenantBranchIds: number[],
  primaryBranchId: number | null,
  assignedBranchIds: number[],
): SearchPermissionScope {
  // Manager searches only their assigned branches within their tenant
  const branchIds = [...new Set([
    ...(primaryBranchId ? [primaryBranchId] : []),
    ...assignedBranchIds,
  ])].filter((id) => tenantBranchIds.includes(id));

  return {
    allowedEntities: ALL_ENTITIES,
    tenantId,
    branchIds: branchIds.length > 0 ? branchIds : [-1],
    isGlobal: false,
  };
}

function resolveSalesmanScope(
  tenantId: string,
  tenantBranchIds: number[],
  userId: number,
  branchId: number | null,
): SearchPermissionScope {
  const validBranch = branchId && tenantBranchIds.includes(branchId) ? [branchId] : [-1];
  return {
    allowedEntities: SALESMAN_ENTITIES,
    tenantId,
    branchIds: validBranch,
    isGlobal: false,
    additionalFilters: {
      createdByUserId: userId,
      customerFilterMode: 'linked',
    },
  };
}

function resolveViewerScope(
  tenantId: string,
  tenantBranchIds: number[],
  branchId: number | null,
  assignedBranchIds: number[],
  rolePermissions?: any,
): SearchPermissionScope {
  const branchIds = [...new Set([
    ...(branchId ? [branchId] : []),
    ...assignedBranchIds,
  ])].filter((id) => tenantBranchIds.includes(id));

  // Determine allowed entities from role permissions
  let allowedEntities: SearchEntityType[] = [];

  if (rolePermissions) {
    // Handle wildcard permissions {"*": true}
    if (typeof rolePermissions === 'object' && !Array.isArray(rolePermissions) && rolePermissions['*'] === true) {
      allowedEntities = [...ALL_ENTITIES];
    } else if (Array.isArray(rolePermissions)) {
      // Handle permission array [{module: "customer", action: "view"}, ...]
      const viewableModules = rolePermissions
        .filter((p: any) => p.action === 'view')
        .map((p: any) => p.module);

      allowedEntities = [...new Set(
        viewableModules
          .map((m: string) => MODULE_ENTITY_MAP[m])
          .filter(Boolean)
      )] as SearchEntityType[];
    }
  }

  // Fallback: at least let them search Stage 1 entities
  if (allowedEntities.length === 0) {
    allowedEntities = [...STAGE_1_ENTITIES];
  }

  return {
    allowedEntities,
    tenantId,
    branchIds: branchIds.length > 0 ? branchIds : [-1],
    isGlobal: false,
  };
}
