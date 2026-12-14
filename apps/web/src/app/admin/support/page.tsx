"use client";

import { NotificationsAndSupport } from "@/components/NotificationsAndSupport";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";

export default function AdminSupportPage() {
  return <NotificationsAndSupport role="ADMIN" navItems={ADMIN_NAV_ITEMS} />;
}
