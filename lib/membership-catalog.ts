export const MEMBERSHIP_LEVELS = [
  {
    slug: "business-membership", name: "Business", monthly: 49, annual: 490, seats: 2,
    description: "Build your presence. Find your people. Open new doors.",
    features: ["Business profile and member directory access", "Opportunity publishing", "Community networking", "Member pricing for Alliance events"],
  },
  {
    slug: "growth-alliance", name: "Growth Alliance", monthly: 99, annual: 990, seats: 3,
    description: "Turn meaningful connections into a focused growth strategy.",
    features: ["Everything in Business", "Quarterly strategy session", "Curated introduction support", "Executive roundtables"],
  },
  {
    slug: "corporate-enterprise", name: "Corporate Partner", monthly: 249, annual: 2490, seats: 10,
    description: "Connect your team to the partnerships that move business forward.",
    features: ["Everything in Growth Alliance", "Supplier and teaming outreach", "Quarterly partnership planning", "Corporate recognition"],
  },
] as const;

export const FOUNDING_OFFER = { slug: "founding-alliance", firstYear: 790, renewal: 990, limit: 25 } as const;
