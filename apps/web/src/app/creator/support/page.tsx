"use client";

import { NotificationsAndSupport } from "@/components/NotificationsAndSupport";
import { CREATOR_NAV_ITEMS } from "@/lib/creator";

export default function CreatorSupportPage() {
  return <NotificationsAndSupport role="CREATOR" navItems={CREATOR_NAV_ITEMS} />;
}
