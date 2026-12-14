"use client";

import { NotificationsAndSupport } from "@/components/NotificationsAndSupport";
import { BRAND_NAV_ITEMS } from "@/lib/brand";

export default function BrandSupportPage() {
  return <NotificationsAndSupport role="BRAND" navItems={BRAND_NAV_ITEMS} />;
}
