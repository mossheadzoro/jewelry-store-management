"use client";

import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { DemoBanner } from "@/components/DemoBanner";

/**
 * Shared layout for all main app pages.
 * The sidebar mounts ONCE here and persists across all page navigations
 * instead of re-mounting on every route change.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <div className="flex flex-col flex-1 min-w-0 min-h-screen">
        <DemoBanner />
        {children}
      </div>
    </SidebarProvider>
  );
}
