export type PlanTier = "starter" | "professional" | "enterprise";
export type OrgRole = "owner" | "admin" | "staff";
export type MemberTier = "bronze" | "silver" | "gold";
export type MemberStatus = "active" | "pending" | "lapsed" | "archived";
export type DuesPaymentMethod = "cash" | "check" | "card" | "ach" | "other";

export type MembershipPlanCategory =
  | "founding"
  | "individual"
  | "business"
  | "corporate"
  | "enterprise"
  | "strategic_partner"
  | "sponsorship";

export type VisibilityScope = "public" | "members_only" | "private";

export type BusinessSizeBand =
  | "solo"
  | "2_10"
  | "11_50"
  | "51_200"
  | "201_500"
  | "500_plus";

export type GovConExperienceLevel =
  | "none"
  | "exploring"
  | "subcontractor"
  | "prime_contractor";

export type AiReadinessLevel =
  | "unassessed"
  | "exploring"
  | "piloting"
  | "operational"
  | "ai_native";

export type OpportunityCategory =
  | "strategic_partnership"
  | "gov_contract"
  | "commercial_contract"
  | "subcontracting"
  | "supplier_opportunity"
  | "rfp"
  | "rfq"
  | "business_referral"
  | "joint_venture"
  | "collaboration"
  | "workforce"
  | "sponsorship";

export type OpportunitySourceType =
  | "member"
  | "alliance"
  | "evogovcon"
  | "partner";

export type AllianceEventType =
  | "executive_roundtable"
  | "strategic_networking"
  | "business_matchmaking"
  | "govcon_workshop"
  | "ai_workshop"
  | "procurement_readiness"
  | "business_showcase"
  | "partner_hosted"
  | "founding_gathering"
  | "general";

export type MembershipEntitlements = {
  max_reps?: number;
  post_opportunities?: boolean;
  strategic_intros?: boolean;
  founding_badge?: boolean;
  bolt_concierge?: boolean;
  private_events?: boolean;
};

export type MembershipPlanRow = {
  id: string;
  org_id: string;
  slug: string;
  name: string;
  tier_category: MembershipPlanCategory;
  tagline: string | null;
  description: string | null;
  monthly_price: number | null;
  annual_price: number | null;
  promotional_price: number | null;
  promotional_label: string | null;
  included_seats: number;
  is_founding: number | boolean;
  is_public: number | boolean;
  is_active: number | boolean;
  sort_order: number;
  entitlements_json: MembershipEntitlements | string | null;
};

export type BusinessProfileRow = {
  member_id: string;
  org_id: string;
  headline: string | null;
  industry: string | null;
  business_size: BusinessSizeBand | null;
  years_in_business: number | null;
  headquarters_city: string | null;
  headquarters_state: string | null;
  service_areas_json: string[] | string | null;
  products_services_json: string[] | string | null;
  core_capabilities_json: string[] | string | null;
  target_customers_json: string[] | string | null;
  business_objectives_json: string[] | string | null;
  partnership_interests_json: string[] | string | null;
  business_challenges_json: string[] | string | null;
  naics_codes_json: string[] | string | null;
  govcon_experience: GovConExperienceLevel;
  certifications_json: string[] | string | null;
  capability_statement_doc_id: string | null;
  capability_statement_url: string | null;
  social_profiles_json: Record<string, string> | string | null;
  ai_readiness_level: AiReadinessLevel;
  technology_needs_json: string[] | string | null;
  collaboration_preferences_json: string[] | string | null;
  open_to_introductions: number | boolean;
  allow_direct_messages: number | boolean;
  visibility_level: VisibilityScope;
  privacy_controls_json: Record<string, VisibilityScope> | string | null;
  completeness_score: number;
};

// Shared values mirror the corresponding ENUM columns in schema_mysql.sql.
export type MarketplaceKind = "deal" | "job";
export type MarketplaceStatus = "pending" | "approved" | "archived";
export type DocumentCategory = "governing" | "minutes" | "financial" | "policies" | "capability_statement" | "readiness_guide" | "other";
export type CommitteeType = "executive" | "finance" | "committee";
export type VoteStatus = "open" | "closed";
export type IssueStatus = "urgent" | "watch" | "monitoring" | "resolved";
export type OfficialLevel = "federal" | "state" | "local";
export type InviteRole = "admin" | "staff" | "member";

export type MemberRow = {
  id: string;
  org_id: string;
  user_id: string | null;
  business_name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  category: string | null;
  tier: MemberTier;
  status: MemberStatus;
  member_since: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  plan_id: string | null;
  market_region: string;
  billing_interval: "monthly" | "annual" | "custom";
  is_founding: number | boolean;
  auto_renew: number | boolean;
};

export type DirectoryListingRow = {
  id: string;
  org_id: string;
  member_id: string;
  is_public: number | boolean;
  description: string | null;
  website_url: string | null;
  address: string | null;
  logo_url: string | null;
  featured: number | boolean;
  updated_at: string;
};

export type OrgMemberRow = {
  id: string;
  org_id: string;
  user_id: string;
  role: OrgRole;
  created_at: string;
};

export type OrgInviteRow = {
  id: string;
  org_id: string;
  email: string;
  role: InviteRole;
  token: string;
  member_id: string | null;
  invited_by: string | null;
  accepted_at: string | null;
  expires_at: string;
  created_at: string;
};
