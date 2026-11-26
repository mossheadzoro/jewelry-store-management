"use client";

import React, { useState } from "react";
import { useSession } from "next-auth/react";
import {
  IconSparkles,
  IconAlertTriangle,
  IconKey,
  IconCheck,
  IconX,
  IconMail,
  IconPhone,
  IconBrandWhatsapp,
} from "@tabler/icons-react";

export function DemoBanner() {
  const { data: session } = useSession();
  const [showModal, setShowModal] = useState(false);
  const [licenseKeyInput, setLicenseKeyInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unlockMessage, setUnlockMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const subscription = (session?.user as any)?.subscription;

  // Only render for active demo accounts
  if (!subscription || !subscription.isDemo) {
    return null;
  }

  const isExpired = subscription.status === "TRIAL_EXPIRED";
  const trialExpiresAt = subscription.trialExpiresAt ? new Date(subscription.trialExpiresAt) : null;
  const daysLeft = trialExpiresAt
    ? Math.max(0, Math.ceil((trialExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  const handleUnlockWithKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) return;

    setIsSubmitting(true);
    setUnlockMessage(null);

    try {
      const res = await fetch("/api/admin/subscription/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactEmail: session?.user?.email,
          tier: "PROFESSIONAL",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to validate license key.");
      }

      setUnlockMessage({
        type: "success",
        text: "🎉 Congratulations! Full license activated. Reloading dashboard...",
      });

      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      setUnlockMessage({
        type: "error",
        text: err.message || "Invalid or expired license key.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* Top Notification Bar */}
      <div
        className={`w-full px-4 py-2 text-sm flex items-center justify-between shadow-sm z-30 transition-colors ${
          isExpired || daysLeft <= 0
            ? "bg-red-600 text-white"
            : "bg-gradient-to-r from-amber-600 to-amber-700 text-white"
        }`}
      >
        <div className="flex items-center gap-2 font-medium">
          {isExpired || daysLeft <= 0 ? (
            <>
              <IconAlertTriangle className="w-5 h-5 animate-pulse text-amber-200" />
              <span>
                <strong>Trial Expired:</strong> Your 14-day interactive demo has ended. Write operations are locked.
              </span>
            </>
          ) : (
            <>
              <IconSparkles className="w-5 h-5 text-amber-200" />
              <span>
                <strong>Demo Mode:</strong> {daysLeft} day{daysLeft === 1 ? "" : "s"} remaining with pre-loaded mock jewellery & RFID.
              </span>
            </>
          )}
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="ml-4 px-3 py-1 bg-white text-gray-900 font-semibold rounded-md text-xs hover:bg-amber-50 active:scale-95 shadow transition-all cursor-pointer whitespace-nowrap"
        >
          {isExpired || daysLeft <= 0 ? "Unlock Full Software" : "Upgrade to Full Version"}
        </button>
      </div>

      {/* Upgrade & License Activation Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-200 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 p-6 text-white relative">
              <button
                onClick={() => setShowModal(false)}
                className="absolute top-4 right-4 text-white/80 hover:text-white p-1 rounded-full hover:bg-white/10"
              >
                <IconX className="w-5 h-5" />
              </button>
              <h3 className="text-xl font-bold flex items-center gap-2">
                <IconSparkles className="w-6 h-6 text-amber-200" />
                Unlock Full Jewelry ERP License
              </h3>
              <p className="text-amber-100 text-xs mt-1">
                Transition seamlessly from demo to your production store with zero downtime.
              </p>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6">
              {/* Feature Comparison */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Full Version Includes:
                </h4>
                <ul className="grid grid-cols-2 gap-2 text-xs text-gray-700 dark:text-gray-300">
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Unlimited daily billing</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Multi-branch management</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>GST & Excel bulk export</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Karigar & metal ledgers</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Live RFID bulk inventory</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <IconCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Automated cloud backups</span>
                  </li>
                </ul>
              </div>

              {/* Enter License Key Form */}
              <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                  Already Have an Official License Key?
                </h4>
                <form onSubmit={handleUnlockWithKey} className="space-y-3">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <IconKey className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                      <input
                        type="text"
                        placeholder="e.g. ERP-JEWEL-M9K..."
                        value={licenseKeyInput}
                        onChange={(e) => setLicenseKeyInput(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSubmitting || !licenseKeyInput.trim()}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-md shadow disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmitting ? "Activating..." : "Activate"}
                    </button>
                  </div>
                  {unlockMessage && (
                    <div
                      className={`text-xs p-2 rounded ${
                        unlockMessage.type === "success"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                      }`}
                    >
                      {unlockMessage.text}
                    </div>
                  )}
                </form>
              </div>

              {/* Contact Sales / Support CTA */}
              <div className="bg-gray-50 dark:bg-gray-800/60 p-4 rounded-lg border border-gray-200 dark:border-gray-700/60 space-y-3 text-center">
                <p className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  Need a license key or custom enterprise quote? Contact our team directly:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <a
                    href="mailto:moualerp@gmail.com?subject=Inquiry:%20Upgrade%20Jewelry%20ERP%20License"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-amber-500"
                  >
                    <IconMail className="w-3.5 h-3.5 text-amber-600" />
                    moualerp@gmail.com
                  </a>
                  <a
                    href="https://wa.me/919999999999?text=Hello,%20I%20would%20like%20to%20unlock%20the%20full%20Jewelry%20ERP%20version."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow"
                  >
                    <IconBrandWhatsapp className="w-3.5 h-3.5" />
                    WhatsApp Us
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
