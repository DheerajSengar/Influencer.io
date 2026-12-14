export const ADMIN_NAV_ITEMS = [
  { label: "Overview", href: "/admin" },
  { label: "Brand Approvals", href: "/admin/brands" },
  { label: "Product & Rule Reviews", href: "/admin/catalog" },
  { label: "Creators", href: "/admin/creators" },
  { label: "Transactions & Commissions", href: "/admin/transactions" },
  { label: "Payouts", href: "/admin/payouts" },
  { label: "Notifications & Support", href: "/admin/support" },
];

export interface AdminOverview {
  pendingBrands: number;
  pendingProducts: number;
  pendingRules: number;
  pendingTransactions: number;
  estimatedCommissions: number;
  pendingPayoutAmount: number;
}
