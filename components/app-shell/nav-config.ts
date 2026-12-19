export type NavItem = {
  label: string;
  href: string;
  icon: string;
  requiresAdvocacy?: boolean;
};

export type NavSection = {
  label: string;
  items: NavItem[];
};

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Executive Intelligence",
    items: [
      { label: "Command Overview", href: "/dashboard", icon: "◈" },
      { label: "Executive Analytics", href: "/analytics", icon: "📈" },
    ],
  },
  {
    label: "Business Network",
    items: [
      { label: "Alliance Members", href: "/members", icon: "🏢" },
      { label: "Public Network Directory", href: "/directory", icon: "🌐" },
      { label: "Matchmaking & Connections", href: "/connections", icon: "🤝" },
      { label: "Strategic Referrals", href: "/referrals", icon: "↗" },
    ],
  },
  {
    label: "Opportunities & Engagement",
    items: [
      { label: "Opportunity Center", href: "/opportunity-admin", icon: "🎯" },
      { label: "Growth, Teams & Impact", href: "/growth-admin", icon: "📊" },
      { label: "Member Offers & Jobs", href: "/marketplace", icon: "💼" },
      { label: "Alliance Events", href: "/events", icon: "🗓️" },
      { label: "QR Event Check-In", href: "/checkin", icon: "📱" },
      { label: "Ribbon Cuttings & Milestones", href: "/milestones", icon: "🎀" },
      { label: "Community Stories", href: "/stories", icon: "📰" },
      { label: "Communications Hub", href: "/communications", icon: "📧" },
    ],
  },
  {
    label: "Membership & Revenue",
    items: [
      { label: "Membership Tiers", href: "/settings/membership", icon: "⚙️" },
      { label: "Invoices & Billing", href: "/dues", icon: "💳" },
      { label: "Sponsorship Management", href: "/sponsorships", icon: "⭐" },
    ],
  },
  {
    label: "Alliance Leadership",
    items: [
      { label: "Leadership Council", href: "/board", icon: "🏛️" },
      { label: "Advisory Committees", href: "/committees", icon: "👥" },
      { label: "Meetings & Agendas", href: "/meetings", icon: "📋" },
      { label: "Council Voting", href: "/voting", icon: "🗳️" },
      { label: "Document Vault", href: "/documents", icon: "📁" },
      {
        label: "Policy & Market Watch",
        href: "/advocacy",
        icon: "⚖️",
        requiresAdvocacy: true,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Alliance Settings", href: "/settings/organization", icon: "🛠️" },
      { label: "Administrator Team", href: "/settings/team", icon: "🔐" },
    ],
  },
];
