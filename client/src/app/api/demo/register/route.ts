import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { sendDemoWelcomeEmail } from "@/lib/emailService";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, email, shopName, phone, password: userPassword } = body;

    // 1. Validation
    if (!name || !email || !shopName) {
      return NextResponse.json(
        { error: "Name, email, and shop name are required to launch a demo." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check for existing user or tenant
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please login or use a different email." },
        { status: 409 }
      );
    }

    const existingTenant = await prisma.tenantSubscription.findUnique({
      where: { contactEmail: cleanEmail },
    });
    if (existingTenant) {
      return NextResponse.json(
        { error: "A subscription already exists for this email address." },
        { status: 409 }
      );
    }

    // 2. Generate Credentials and 14-Day Trial Limits
    const password = userPassword && userPassword.length >= 6 ? userPassword : `Demo@${Math.floor(1000 + Math.random() * 9000)}`;
    const hashedPassword = await bcrypt.hash(password, 10);
    const tenantId = `tenant_demo_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const trialStartedAt = new Date();
    const trialExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days

    // 3. Provisioning Transaction
    const result = await prisma.$transaction(async (tx) => {
      // (a) Create TenantSubscription
      const subscription = await tx.tenantSubscription.create({
        data: {
          tenantId,
          businessName: shopName,
          contactEmail: cleanEmail,
          contactPhone: phone || null,
          tier: "DEMO_TRIAL",
          status: "TRIAL_ACTIVE",
          isDemo: true,
          trialStartedAt,
          trialExpiresAt,
          maxBranches: 1,
          maxInvoicesPerDay: 10,
          canExportData: false,
          enableRFIDLive: true,
        },
      });

      // (b) Create DemoLead record
      await tx.demoLead.create({
        data: {
          name,
          email: cleanEmail,
          shopName,
          phone: phone || null,
          source: body.source || "WEBSITE_BOOK_DEMO",
          tenantSubscriptionId: subscription.id,
        },
      });

      // (c) Create Demo Branch
      const baseBranchName = `${shopName} (Demo Branch)`;
      const existingBranch = await tx.branch.findUnique({
        where: { name: baseBranchName },
      });
      const branchName = existingBranch
        ? `${shopName} (Demo-${Date.now().toString(36).slice(-4).toUpperCase()})`
        : baseBranchName;
      const branch = await tx.branch.create({
        data: {
          name: branchName,
          address: "101 Jewellers Market, MG Road",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400001",
          phone: phone || "9999999999",
          email: cleanEmail,
          isDemoBranch: true,
          tenantId,
        },
      });

      // (d) Create BranchSettings
      await tx.branchSettings.create({
        data: {
          branchId: branch.id,
          shopName,
          gstNumber: "27AAAAA0000A1Z5",
          currency: "INR",
          address: "101 Jewellers Market, MG Road, Mumbai",
          invoiceHeaderText: `${shopName} - Certified Gold & Diamond Jewellers`,
          termsAndConditions: "1. 100% HUID Hallmarked Jewellery. 2. Demo invoice for presentation only.",
        },
      });

      // (e) Resolve or Create Admin Role
      let adminRole = await tx.role.findFirst({
        where: { name: "ADMIN" },
      });
      if (!adminRole) {
        adminRole = await tx.role.create({
          data: {
            name: "ADMIN",
            description: "Super Administrator",
            permissions: { "*": true },
            isSystem: true,
          },
        });
      }

      // (f) Create Admin User for the Demo
      const user = await tx.user.create({
        data: {
          name,
          email: cleanEmail,
          password: hashedPassword,
          systemRole: "ADMIN",
          branchId: branch.id,
          tenantId,
          roleId: adminRole.id,
          phone: phone || null,
        },
      });

      // (g) Seed Mock Inventory (Categories, Subcategories, Items, RFID)
      const goldCat = await tx.category.create({
        data: {
          name: "Gold Ornaments",
          description: "22K and 18K Hallmarked Gold Jewellery",
          branchId: branch.id,
        },
      });

      const diamondCat = await tx.category.create({
        data: {
          name: "Diamond Jewellery",
          description: "Certified Diamond Rings and Pendants",
          branchId: branch.id,
        },
      });

      const necklaceSub = await tx.subCategory.create({
        data: {
          name: "Bridal Necklaces",
          categoryId: goldCat.id,
          branchId: branch.id,
        },
      });

      const ringSub = await tx.subCategory.create({
        data: {
          name: "Solitaire Rings",
          categoryId: diamondCat.id,
          branchId: branch.id,
        },
      });

      const bangleSub = await tx.subCategory.create({
        data: {
          name: "Kada & Bangles",
          categoryId: goldCat.id,
          branchId: branch.id,
        },
      });

      // Seed Product Items
      const necklace = await tx.productItem.create({
        data: {
          name: "22K Temple Gold Necklace Set",
          barcode: `DM-NECK-${Date.now().toString().slice(-6)}`,
          productCode: `NECK-${Date.now().toString().slice(-4)}`,
          huidNumber: `HUID${Math.floor(100000 + Math.random() * 900000)}`,
          gsWeight: 38.5,
          ntWeight: 37.8,
          purity: 91.6,
          price: 245000,
          quantity: 1,
          branchId: branch.id,
          subCategoryId: necklaceSub.id,
        },
      });

      const ring = await tx.productItem.create({
        data: {
          name: "18K Diamond Solitaire Engagement Ring",
          barcode: `DM-RING-${Date.now().toString().slice(-6)}`,
          productCode: `RING-${Date.now().toString().slice(-4)}`,
          huidNumber: `HUID${Math.floor(100000 + Math.random() * 900000)}`,
          gsWeight: 4.8,
          ntWeight: 4.5,
          purity: 75.0,
          price: 85000,
          quantity: 1,
          branchId: branch.id,
          subCategoryId: ringSub.id,
        },
      });

      const bangles = await tx.productItem.create({
        data: {
          name: "22K Handcrafted Antique Bangles (Pair)",
          barcode: `DM-BAN-${Date.now().toString().slice(-6)}`,
          productCode: `BAN-${Date.now().toString().slice(-4)}`,
          huidNumber: `HUID${Math.floor(100000 + Math.random() * 900000)}`,
          gsWeight: 42.1,
          ntWeight: 42.1,
          purity: 91.6,
          price: 280000,
          quantity: 1,
          branchId: branch.id,
          subCategoryId: bangleSub.id,
        },
      });

      // Attach Mock RFID tags to showcase live RFID scanning
      await tx.rFIDTag.create({
        data: {
          epc: `E2801160${Date.now().toString(16).toUpperCase()}`,
          status: "ASSIGNED",
          productItemId: necklace.id,
          branchId: branch.id,
          lastSeenAt: new Date(),
        },
      });

      await tx.rFIDTag.create({
        data: {
          epc: `E2801161${(Date.now() + 1).toString(16).toUpperCase()}`,
          status: "ASSIGNED",
          productItemId: ring.id,
          branchId: branch.id,
          lastSeenAt: new Date(),
        },
      });

      return {
        tenantId: subscription.tenantId,
        businessName: subscription.businessName,
        branchId: branch.id,
        userId: user.id,
        email: cleanEmail,
        trialExpiresAt: subscription.trialExpiresAt,
      };
    });

    // 4. Send Confirmation / Welcome Email (async non-blocking)
    sendDemoWelcomeEmail({
      toEmail: cleanEmail,
      recipientName: name,
      shopName,
      password,
      trialExpiresAt,
    }).catch((err) => console.error("Email dispatch failed:", err));

    return NextResponse.json({
      success: true,
      message: "14-day Demo Trial environment successfully provisioned.",
      data: {
        tenantId: result.tenantId,
        shopName: result.businessName,
        email: result.email,
        password, // Provided so the frontend can auto-fill or display to the user
        trialExpiresAt: result.trialExpiresAt,
        loginUrl: "/login",
      },
    });
  } catch (error: any) {
    console.error("Demo registration error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to provision demo environment." },
      { status: 500 }
    );
  }
}
