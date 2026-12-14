export interface CreatorProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  avatarUrl: string | null;
  instagramHandle: string | null;
  instagramId: string | null;
  youtubeChannelId: string | null;
}

export interface CreatorStats {
  activeLinks: number;
  totalClicks: number;
  confirmedEarnings: number;
}

export interface CatalogProduct {
  id: string;
  title: string;
  description: string | null;
  price: string;
  currency: string;
  productUrl: string;
  imageUrl: string | null;
  category: string | null;
  brand: {
    id: string;
    companyName: string;
    logoUrl: string | null;
    website: string | null;
  };
  commissionRules: Array<{
    id: string;
    type: "PERCENTAGE" | "FIXED";
    rate: string;
    cookieWindowDays: number;
  }>;
}

export interface AffiliateLinkItem {
  id: string;
  productId: string;
  shortCode: string;
  targetUrl: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  isActive: boolean;
  createdAt: string;
  product: {
    id: string;
    title: string;
    price: string;
    currency: string;
    brand: {
      companyName: string;
    };
  };
  _count: {
    clickLogs: number;
  };
}

export const CREATOR_NAV_ITEMS = [
  { label: "Overview", href: "/creator" },
  { label: "Product Catalog", href: "/creator/catalog" },
  { label: "Affiliate Links", href: "/creator/links" },
  { label: "Creator Profile", href: "/creator/profile" },
  { label: "Auto DM & Replies", href: "/creator/automations" },
  { label: "Analytics", href: "/creator/analytics" },
  { label: "Earnings & Payouts", href: "/creator/earnings" },
  { label: "Notifications & Support", href: "/creator/support" },
];

export function getShareableTrackingUrl(shortCode: string): string {
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  return `${apiBase}/r/${shortCode}`;
}
