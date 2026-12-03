import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const defaultTenantId = "default-tenant";

  await prisma.tenantSubscription.upsert({
    where: { tenantId: defaultTenantId },
    update: {},
    create: {
      tenantId: defaultTenantId,
      businessName: "Jewelry Store Main",
      contactEmail: "admin@jewels.com",
      tier: "ENTERPRISE",
      status: "ACTIVE_PAID",
      isDemo: false,
      maxBranches: 999,
      canExportData: true,
      maxInvoicesPerDay: null,
    },
  });

  // Create a default branch if it doesn't exist
  const defaultBranch = await prisma.branch.upsert({
    where: { tenantId_email: { tenantId: defaultTenantId, email: "main@branch.com" } },
    update: {},
    create: {
      tenantId: defaultTenantId,
      name: "Main Branch",
      address: "123 Kulpi Road",
      city: "Baruipur",
      state: "West Bengal",
      pincode: "700144",
      country: "India",
      phone: "9999999999",
      email: "main@branch.com",
    },
  });

  // Hash password for admin
  const hashedPassword = await bcrypt.hash("admin123", 10);

  // Create Admin Role
  const adminRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: defaultTenantId, name: 'ADMIN' } },
    update: {},
    create: {
      tenantId: defaultTenantId,
      name: 'ADMIN',
      description: 'Super Administrator',
      permissions: { "*": true },
      isSystem: true,
    }
  });

  // Create Manager Role
  const managerRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: defaultTenantId, name: 'MANAGER' } },
    update: {},
    create: {
      tenantId: defaultTenantId,
      name: 'MANAGER',
      description: 'Store Manager',
      permissions: {
        "Dashboard": ["VIEW_DASHBOARD", "VIEW_SALES_ANALYTICS", "VIEW_REVENUE"],
        "Customers": ["VIEW_CUSTOMER", "CREATE_CUSTOMER", "EDIT_CUSTOMER", "EXPORT_CUSTOMERS", "VIEW_CUSTOMER_WALLET"],
        "Jewellery": ["ADD_JEWELLERY", "EDIT_JEWELLERY", "CHANGE_PRICE", "UPLOAD_IMAGES", "PRINT_BARCODE"],
        "Inventory": ["VIEW_STOCK", "ADD_STOCK", "TRANSFER_STOCK", "STOCK_ADJUSTMENT"],
        "Orders": ["VIEW_ORDERS", "CREATE_ORDERS", "MODIFY_ORDERS", "CANCEL_ORDERS", "DELIVER_ORDERS", "APPROVE_ORDERS"],
        "Gold Rate": ["VIEW_RATE", "UPDATE_GOLD_RATE", "LOCK_RATE"],
        "Saving Scheme": ["CREATE_SCHEME", "EDIT_SCHEME", "CLOSE_SCHEME", "APPROVE_BONUS"],
        "Coupons": ["CREATE_COUPON", "EDIT_COUPON", "DISABLE_COUPON"],
        "Reports": ["VIEW_REPORTS", "EXPORT_PDF", "EXPORT_EXCEL", "PRINT_REPORTS"],
        "Finance": ["VIEW_PAYMENTS", "RECEIVE_PAYMENT", "APPLY_DISCOUNT"],
        "Settings": ["VIEW_SETTINGS"]
      },
      isSystem: true,
    }
  });

  // Create Sales Staff Role
  const salesRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: defaultTenantId, name: 'SALES_STAFF' } },
    update: {},
    create: {
      tenantId: defaultTenantId,
      name: 'SALES_STAFF',
      description: 'Sales Staff',
      permissions: {
        "Dashboard": ["VIEW_DASHBOARD"],
        "Customers": ["VIEW_CUSTOMER", "CREATE_CUSTOMER", "EDIT_CUSTOMER"],
        "Jewellery": ["PRINT_BARCODE"],
        "Inventory": ["VIEW_STOCK"],
        "Orders": ["VIEW_ORDERS", "CREATE_ORDERS", "MODIFY_ORDERS"],
        "Gold Rate": ["VIEW_RATE"],
        "Saving Scheme": ["CREATE_SCHEME", "EDIT_SCHEME"]
      },
      isSystem: true,
    }
  });

  // Create Billing Staff Role
  const billingRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: defaultTenantId, name: 'BILLING_STAFF' } },
    update: {},
    create: {
      tenantId: defaultTenantId,
      name: 'BILLING_STAFF',
      description: 'Billing & Cash Counter Staff',
      permissions: {
        "Dashboard": ["VIEW_DASHBOARD"],
        "Customers": ["VIEW_CUSTOMER", "CREATE_CUSTOMER", "EDIT_CUSTOMER", "VIEW_CUSTOMER_WALLET"],
        "Inventory": ["VIEW_STOCK"],
        "Orders": ["VIEW_ORDERS", "DELIVER_ORDERS"],
        "Gold Rate": ["VIEW_RATE"],
        "Finance": ["VIEW_PAYMENTS", "RECEIVE_PAYMENT", "APPLY_DISCOUNT"]
      },
      isSystem: true,
    }
  });

  // Create admin user
  await prisma.user.upsert({
    where: { email: "admin@jewels.com" },
    update: {
      systemRole: "ADMIN",
    },
    create: {
      name: "Admin",
      email: "admin@jewels.com",
      password: hashedPassword,
      roleId: adminRole.id,
      systemRole: "ADMIN",
      gender: "MALE",
      phone: "9876543210",
      branchId: defaultBranch.id,
      tenantId: defaultTenantId,
    },
  });

  // Create manager user
  await prisma.user.upsert({
    where: { email: "manager@jewels.com" },
    update: {
      systemRole: "MANAGER",
      roleId: managerRole.id,
    },
    create: {
      name: "Manager",
      email: "manager@jewels.com",
      password: hashedPassword,
      roleId: managerRole.id,
      systemRole: "MANAGER",
      gender: "MALE",
      phone: "9876543211",
      branchId: defaultBranch.id,
      tenantId: defaultTenantId,
    },
  });

  // Create salesman user
  await prisma.user.upsert({
    where: { email: "salesman@jewels.com" },
    update: {
      systemRole: "SALESMAN",
      roleId: salesRole.id,
    },
    create: {
      name: "Salesman",
      email: "salesman@jewels.com",
      password: hashedPassword,
      roleId: salesRole.id,
      systemRole: "SALESMAN",
      gender: "MALE",
      phone: "9876543212",
      branchId: defaultBranch.id,
      tenantId: defaultTenantId,
    },
  });

  console.log("✅ Admin, Manager, and Salesman seeded successfully.");



}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
