export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface BrandProfile {
  id: string;
  userId: string;
  companyName: string;
  website: string | null;
  description: string | null;
  logoUrl: string | null;
  verificationStatus: ApprovalStatus;
  verifiedAt: string | null;
}

export interface BrandStats {
  totalProducts: number;
  approvedProducts: number;
  pendingRules: number;
}

export interface CommissionRule {
  id: string;
  productId: string;
  brandId: string;
  type: "PERCENTAGE" | "FIXED";
  rate: string;
  cookieWindowDays: number;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  product?: {
    id: string;
    title: string;
    price: string;
    currency: string;
  };
}

export interface BrandProduct {
  id: string;
  brandId: string;
  title: string;
  description: string | null;
  price: string;
  currency: string;
  productUrl: string;
  imageUrl: string | null;
  category: string | null;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  createdAt: string;
  commissionRules?: CommissionRule[];
}

export const BRAND_NAV_ITEMS = [
  { label: "Overview", href: "/brand" },
  { label: "Brand Verification", href: "/brand/verification" },
  { label: "Products", href: "/brand/products" },
  { label: "Commission Rules", href: "/brand/commission-rules" },
  { label: "Analytics", href: "/brand/analytics" },
  { label: "Sales Data Upload", href: "/brand/sales" },
  { label: "Reports", href: "/brand/reports" },
  { label: "Notifications & Support", href: "/brand/support" },
];

export function statusBadgeClass(status: ApprovalStatus): string {
  switch (status) {
    case "APPROVED":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "REJECTED":
      return "bg-red-500/15 text-red-300 border-red-500/30";
    default:
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  }
}
