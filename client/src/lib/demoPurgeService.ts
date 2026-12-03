import { prisma } from "@/lib/prisma";

export interface PurgeResult {
  tenantId: string;
  businessName: string;
  purged: boolean;
  reason?: string;
}

/**
 * Permanently deletes all ERP data belonging to an expired demo tenant while
 * preserving the lightweight DemoLead contact record (with tenantSubscriptionId = null)
 * for sales follow-up.
 *
 * SAFETY: Strictly refuses to purge "default-tenant", non-demo tenants, or ACTIVE_PAID accounts.
 */
export async function permanentlyPurgeDemoTenant(tenantId: string): Promise<PurgeResult> {
  if (!tenantId || tenantId === "default-tenant") {
    return { tenantId, businessName: "", purged: false, reason: "Refusing to purge protected default-tenant." };
  }

  const tenant = await prisma.tenantSubscription.findUnique({
    where: { tenantId },
    include: {
      branches: { select: { id: true } },
      users: { select: { id: true } },
    },
  });

  if (!tenant) {
    return { tenantId, businessName: "", purged: false, reason: "Tenant not found." };
  }

  if (!tenant.isDemo || tenant.status === "ACTIVE_PAID") {
    return {
      tenantId,
      businessName: tenant.businessName,
      purged: false,
      reason: "Safety guard: Tenant is not an un-converted demo.",
    };
  }

  const branchIds = tenant.branches.map((b) => b.id);
  const userIds = tenant.users.map((u) => u.id);

  await prisma.$transaction(
    async (tx) => {
      // 1. Collect IDs needed for deep child cleanup
      const [customers, karigars, wholesalers, suppliers] = await Promise.all([
        tx.customer.findMany({ where: { tenantId }, select: { id: true } }),
        tx.karigar.findMany({ where: { tenantId }, select: { id: true } }),
        tx.wholesaler.findMany({ where: { tenantId }, select: { id: true } }),
        tx.bullionSupplier.findMany({ where: { tenantId }, select: { id: true } }),
      ]);

      const customerIds = customers.map((c) => c.id);
      const karigarIds = karigars.map((k) => k.id);
      const wholesalerIds = wholesalers.map((w) => w.id);
      const supplierIds = suppliers.map((s) => s.id);

      // 2. Tenant-level logs, security, email, audit records
      await Promise.all([
        tx.enterpriseAuditLog.deleteMany({ where: { tenantId } }),
        tx.technicalRequestLog.deleteMany({ where: { tenantId } }),
        tx.securityAuditLog.deleteMany({ where: { tenantId } }),
        tx.userSessionRecord.deleteMany({ where: { tenantId } }),
        tx.trustedDevice.deleteMany({ where: { tenantId } }),
        tx.securityChallenge.deleteMany({ where: { tenantId } }),
        tx.ipWhitelistRule.deleteMany({ where: { tenantId } }),
        tx.tenantSecurityPolicy.deleteMany({ where: { tenantId } }),
        tx.securityIntegrationConfig.deleteMany({ where: { tenantId } }),
        tx.auditRetentionPolicy.deleteMany({ where: { tenantId } }),
        tx.emailJob.deleteMany({ where: { tenantId } }),
        tx.emailAuditLog.deleteMany({ where: { tenantId } }),
        tx.emailSettings.deleteMany({ where: { tenantId } }),
      ]);

      if (userIds.length > 0) {
        await Promise.all([
          tx.userActivityLog.deleteMany({ where: { userId: { in: userIds } } }),
          tx.recoveryCode.deleteMany({ where: { userId: { in: userIds } } }),
          tx.userSecurity.deleteMany({ where: { userId: { in: userIds } } }),
          tx.userBranch.deleteMany({ where: { userId: { in: userIds } } }),
          tx.auditLog.deleteMany({ where: { performedById: { in: userIds } } }),
          tx.restoreAudit.deleteMany({
            where: {
              OR: [
                { requestedById: { in: userIds } },
                { authorizedById: { in: userIds } },
              ],
            },
          }),
          tx.backupRecord.deleteMany({ where: { createdById: { in: userIds } } }),
        ]);
      }

      // 3. Verification workflows
      if (branchIds.length > 0) {
        const verReqs = await tx.verificationRequest.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const verReqIds = verReqs.map((v) => v.id);
        if (verReqIds.length > 0) {
          await tx.verificationAudit.deleteMany({ where: { verificationRequestId: { in: verReqIds } } });
          await tx.verificationApproval.deleteMany({ where: { verificationRequestId: { in: verReqIds } } });
          await tx.verificationItem.deleteMany({ where: { verificationRequestId: { in: verReqIds } } });
          await tx.verificationRequest.deleteMany({ where: { id: { in: verReqIds } } });
        }
      }

      // 4. RFID subsystem
      if (branchIds.length > 0) {
        await Promise.all([
          tx.rFIDReadEvent.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.rFIDObservation.deleteMany({
            where: { scanSession: { branchId: { in: branchIds } } },
          }),
          tx.rFIDException.deleteMany({
            where: { scanSession: { branchId: { in: branchIds } } },
          }),
          tx.rFIDAssignmentHistory.deleteMany({
            where: { tag: { branchId: { in: branchIds } } },
          }),
        ]);
        await tx.rFIDScanSession.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.rFIDTag.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.rFIDAntenna.deleteMany({
          where: { reader: { branchId: { in: branchIds } } },
        });
        await tx.rFIDReader.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.rFIDZone.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.rFIDSettings.deleteMany({ where: { branchId: { in: branchIds } } });
      }

      // 5. Return & Exchange subsystem + Invoices
      if (branchIds.length > 0) {
        const retTxns = await tx.returnExchangeTransaction.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const retTxnIds = retTxns.map((r) => r.id);
        if (retTxnIds.length > 0) {
          await Promise.all([
            tx.oldGoldSettlement.deleteMany({ where: { transactionId: { in: retTxnIds } } }),
            tx.refundTransaction.deleteMany({ where: { transactionId: { in: retTxnIds } } }),
            tx.returnItemPhoto.deleteMany({ where: { item: { transactionId: { in: retTxnIds } } } }),
            tx.returnInspection.deleteMany({ where: { item: { transactionId: { in: retTxnIds } } } }),
            tx.returnExchangeItem.deleteMany({ where: { transactionId: { in: retTxnIds } } }),
          ]);
          await tx.taxDocument.deleteMany({ where: { branchId: { in: branchIds } } });
          await tx.returnExchangeTransaction.deleteMany({ where: { id: { in: retTxnIds } } });
        }

        const invoices = await tx.invoice.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const invoiceIds = invoices.map((i) => i.id);
        if (invoiceIds.length > 0) {
          await Promise.all([
            tx.creditNote.deleteMany({
              where: {
                OR: [
                  { returnRequest: { originalInvoiceId: { in: invoiceIds } } },
                  { exchangeRequest: { originalInvoiceId: { in: invoiceIds } } },
                ],
              },
            }),
            tx.debitNote.deleteMany({
              where: { exchangeRequest: { originalInvoiceId: { in: invoiceIds } } },
            }),
          ]);
          await Promise.all([
            tx.returnRequest.deleteMany({ where: { originalInvoiceId: { in: invoiceIds } } }),
            tx.replacementRequest.deleteMany({ where: { originalInvoiceId: { in: invoiceIds } } }),
            tx.exchangeRequest.deleteMany({ where: { originalInvoiceId: { in: invoiceIds } } }),
            tx.invoicePayment.deleteMany({ where: { invoiceId: { in: invoiceIds } } }),
            tx.invoiceItem.deleteMany({ where: { invoiceId: { in: invoiceIds } } }),
            tx.schemeRedemption.deleteMany({ where: { invoiceId: { in: invoiceIds } } }),
          ]);
          await tx.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
        }

        await tx.draftInvoice.deleteMany({ where: { branchId: { in: branchIds } } });
      }

      // 6. Bookings, Orders, Saving Schemes
      if (branchIds.length > 0) {
        const bookings = await tx.productBooking.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const bookingIds = bookings.map((b) => b.id);
        if (bookingIds.length > 0) {
          await Promise.all([
            tx.bookingAuditLog.deleteMany({ where: { bookingId: { in: bookingIds } } }),
            tx.bookingLedger.deleteMany({ where: { bookingId: { in: bookingIds } } }),
            tx.bookingTransfer.deleteMany({ where: { bookingId: { in: bookingIds } } }),
            tx.bookingAdvance.deleteMany({ where: { bookingId: { in: bookingIds } } }),
            tx.bookingItem.deleteMany({ where: { bookingId: { in: bookingIds } } }),
            tx.deliverySession.deleteMany({ where: { bookingId: { in: bookingIds } } }),
          ]);
          await tx.productBooking.deleteMany({ where: { id: { in: bookingIds } } });
        }

        const orders = await tx.order.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const orderIds = orders.map((o) => o.id);
        if (orderIds.length > 0) {
          await Promise.all([
            tx.orderApproval.deleteMany({ where: { orderId: { in: orderIds } } }),
            tx.orderVersion.deleteMany({ where: { orderId: { in: orderIds } } }),
            tx.orderDelayReason.deleteMany({ where: { orderId: { in: orderIds } } }),
            tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } }),
            tx.advance.deleteMany({ where: { orderId: { in: orderIds } } }),
          ]);
          await tx.order.deleteMany({ where: { id: { in: orderIds } } });
        }

        const schemes = await tx.savingScheme.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const schemeIds = schemes.map((s) => s.id);
        if (schemeIds.length > 0) {
          await Promise.all([
            tx.schemeDeposit.deleteMany({ where: { schemeId: { in: schemeIds } } }),
            tx.schemeRedemption.deleteMany({ where: { schemeId: { in: schemeIds } } }),
          ]);
          await tx.savingScheme.deleteMany({ where: { id: { in: schemeIds } } });
        }
      }

      // 7. Purchase & Bullion Suppliers
      if (branchIds.length > 0 || supplierIds.length > 0) {
        const supWhere = supplierIds.length > 0 ? { supplierId: { in: supplierIds } } : { branchId: { in: branchIds } };
        await Promise.all([
          tx.purchaseDocument.deleteMany({ where: supWhere }),
          tx.purchaseGSTRecord.deleteMany({ where: branchIds.length > 0 ? { branchId: { in: branchIds } } : supWhere }),
          tx.purchaseGSTPeriod.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.purchaseCreditNote.deleteMany({ where: supWhere }),
          tx.purchaseDebitNote.deleteMany({ where: supWhere }),
          tx.purchaseReturn.deleteMany({ where: supWhere }),
          tx.purchaseMetalTransfer.deleteMany({ where: { sourceBranchId: { in: branchIds } } }),
          tx.purchaseMetalReceipt.deleteMany({ where: supWhere }),
          tx.purchasePayment.deleteMany({ where: supWhere }),
          tx.purchaseInvoiceItem.deleteMany({ where: { invoice: supWhere } }),
          tx.purchaseRateSnapshot.deleteMany({ where: { booking: supWhere } }),
          tx.supplierLedgerEntry.deleteMany({ where: supWhere }),
        ]);
        await tx.purchaseInvoice.deleteMany({ where: supWhere });
        await tx.purchaseBooking.deleteMany({ where: supWhere });
        if (supplierIds.length > 0) {
          await tx.bullionSupplier.deleteMany({ where: { id: { in: supplierIds } } });
        }
      }

      // 8. Karigars & Wholesalers
      if (karigarIds.length > 0) {
        const jobs = await tx.karigarJob.findMany({
          where: { karigarId: { in: karigarIds } },
          select: { id: true },
        });
        const jobIds = jobs.map((j) => j.id);
        if (jobIds.length > 0) {
          await Promise.all([
            tx.karigarJobJewellery.deleteMany({ where: { jobId: { in: jobIds } } }),
            tx.karigarHeldMetal.deleteMany({ where: { karigarJobId: { in: jobIds } } }),
          ]);
          await tx.karigarJob.deleteMany({ where: { id: { in: jobIds } } });
        }
        await tx.karigarHeldMetal.deleteMany({ where: { karigarId: { in: karigarIds } } });
        await tx.karigarCapacity.deleteMany({ where: { karigarId: { in: karigarIds } } });
        await tx.karigar.deleteMany({ where: { id: { in: karigarIds } } });
      }

      if (wholesalerIds.length > 0) {
        await Promise.all([
          tx.wholesalerLedgerEntry.deleteMany({ where: { wholesalerId: { in: wholesalerIds } } }),
          tx.wholesalerCashItem.deleteMany({
            where: { transaction: { wholesalerId: { in: wholesalerIds } } },
          }),
        ]);
        await tx.wholesalerTransaction.deleteMany({ where: { wholesalerId: { in: wholesalerIds } } });
        await tx.wholesaler.deleteMany({ where: { id: { in: wholesalerIds } } });
      }

      // 9. Metal Exchange, Inventory, Categories & Transactions
      if (branchIds.length > 0) {
        const meSessions = await tx.metalExchangeSession.findMany({
          where: { branchId: { in: branchIds } },
          select: { id: true },
        });
        const meIds = meSessions.map((m) => m.id);
        if (meIds.length > 0) {
          await Promise.all([
            tx.metalExchangeAudit.deleteMany({ where: { sessionId: { in: meIds } } }),
            tx.metalExchangeItem.deleteMany({ where: { sessionId: { in: meIds } } }),
          ]);
          await tx.metalExchangeSession.deleteMany({ where: { id: { in: meIds } } });
        }

        await Promise.all([
          tx.stockAuditItem.deleteMany({ where: { audit: { branchId: { in: branchIds } } } }),
          tx.inventoryTransferItem.deleteMany({
            where: {
              transfer: {
                OR: [{ fromBranchId: { in: branchIds } }, { toBranchId: { in: branchIds } }],
              },
            },
          }),
          tx.inventoryLedger.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.inventoryCostLayer.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.productBranchCost.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.huidHistory.deleteMany({ where: { productItem: { branchId: { in: branchIds } } } }),
          tx.stoneDetail.deleteMany({ where: { productItem: { branchId: { in: branchIds } } } }),
          tx.purchase.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.transaction.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.backupLog.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.sequenceTracker.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.goldRateHistoryLedger.deleteMany({ where: { branchId: { in: branchIds } } }),
        ]);

        await tx.stockAudit.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.inventoryTransfer.deleteMany({
          where: { OR: [{ fromBranchId: { in: branchIds } }, { toBranchId: { in: branchIds } }] },
        });
        await tx.productItem.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.subCategory.deleteMany({ where: { branchId: { in: branchIds } } });
        await tx.category.deleteMany({ where: { branchId: { in: branchIds } } });
      }

      // 10. Customers & Tags
      if (customerIds.length > 0) {
        await Promise.all([
          tx.tagAssignmentHistory.deleteMany({ where: { customerId: { in: customerIds } } }),
          tx.customerTag.deleteMany({ where: { customerId: { in: customerIds } } }),
          tx.customerWalletLedger.deleteMany({ where: { CustomerWallet: { customerId: { in: customerIds } } } }),
          tx.kycUploadToken.deleteMany({ where: { customerId: { in: customerIds } } }),
          tx.customerDocument.deleteMany({ where: { customerId: { in: customerIds } } }),
          tx.advance.deleteMany({ where: { customerId: { in: customerIds } } }),
        ]);
        await tx.customerWallet.deleteMany({ where: { customerId: { in: customerIds } } });
        await tx.customer.deleteMany({ where: { id: { in: customerIds } } });
      }
      await tx.tagDefinition.deleteMany({ where: { tenantId } });

      // 11. Users, Branch Settings, Branches & Tenant Root
      if (userIds.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: userIds } },
          data: { createdById: null, branchId: null, roleId: null },
        });
        await tx.user.deleteMany({ where: { id: { in: userIds } } });
      }

      if (branchIds.length > 0) {
        await Promise.all([
          tx.branchSettings.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.orderBookSettings.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.branchApprovalMatrix.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.globalProductSettings.deleteMany({ where: { branchId: { in: branchIds } } }),
          tx.returnExchangePolicySettings.deleteMany({ where: { branchId: { in: branchIds } } }),
        ]);
        await tx.branch.deleteMany({ where: { id: { in: branchIds } } });
      }

      await tx.companySettings.deleteMany({ where: { tenantId } });
      await tx.role.deleteMany({ where: { tenantId } });

      // Preserve DemoLead contact row for sales follow-up, unlink from TenantSubscription
      await tx.demoLead.updateMany({
        where: { tenantSubscriptionId: tenant.id },
        data: { tenantSubscriptionId: null },
      });

      await tx.tenantSubscription.delete({ where: { id: tenant.id } });
    },
    { maxWait: 15000, timeout: 45000 }
  );

  return {
    tenantId,
    businessName: tenant.businessName,
    purged: true,
  };
}
