"use client";

import { useActionState } from "react";
import {
  saveIntelligentBusinessProfile,
  addBusinessRepresentative,
  type FormState,
} from "@/app/actions/business-profile";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export type ProfileEditorInitial = {
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  headline: string;
  description: string;
  websiteUrl: string;
  address: string;
  industry: string;
  businessSize: string;
  yearsInBusiness: string;
  headquartersCity: string;
  headquartersState: string;
  serviceAreas: string;
  productsServices: string;
  coreCapabilities: string;
  targetCustomers: string;
  businessObjectives: string;
  partnershipInterests: string;
  businessChallenges: string;
  naicsCodes: string;
  govconExperience: string;
  certifications: string;
  capabilityStatementUrl: string;
  linkedinUrl: string;
  aiReadinessLevel: string;
  technologyNeeds: string;
  collaborationPrefs: string;
  visibilityLevel: string;
  openToIntroductions: boolean;
  allowDirectMessages: boolean;
  completenessScore: number;
  canManageReps: boolean;
};

export function IntelligentProfileEditor({
  initial,
  representatives,
}: {
  initial: ProfileEditorInitial;
  representatives: {
    id: string;
    full_name: string;
    title: string | null;
    email: string;
    rep_role: string;
  }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveIntelligentBusinessProfile,
    undefined
  );
  const [repState, repAction, repPending] = useActionState<FormState, FormData>(
    addBusinessRepresentative,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <div className="flex flex-col gap-8">
      <form action={action} className="flex flex-col gap-6">
        {/* Section 1: Identity & Privacy */}
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                1. Corporate Identity &amp; Visibility Controls
              </h2>
              <p className="text-xs text-slate-400">
                Determine how {initial.businessName} appears across the public network and member matchmaking.
              </p>
            </div>
            <Badge tone="cyan">
              Completeness: {initial.completenessScore}%
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Primary Contact Name *
              </label>
              <input
                name="contactName"
                required
                defaultValue={initial.contactName}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Business Email *
              </label>
              <input
                type="email"
                name="email"
                required
                defaultValue={initial.email}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Phone
              </label>
              <input
                name="phone"
                defaultValue={initial.phone}
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Executive Value Headline
              </label>
              <input
                name="headline"
                placeholder="Commercial Civil Engineering & Infrastructure Partner in DFW"
                defaultValue={initial.headline}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Profile Privacy Scope
              </label>
              <select
                name="visibilityLevel"
                defaultValue={initial.visibilityLevel}
                className={inputCls}
              >
                <option value="public">Public (Visible on Public Business Network + Members)</option>
                <option value="members_only">Alliance Members Only (Authenticated Hub &amp; Matchmaking)</option>
                <option value="private">Private (Visible Only to Your Company &amp; Alliance Admins)</option>
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Business Description &amp; Track Record
            </label>
            <textarea
              name="description"
              rows={3}
              defaultValue={initial.description}
              placeholder="Describe your organization's core value proposition, differentiators, and ideal clients..."
              className={inputCls}
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Corporate Website
              </label>
              <input
                name="websiteUrl"
                placeholder="https://..."
                defaultValue={initial.websiteUrl}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                LinkedIn Company URL
              </label>
              <input
                name="linkedinUrl"
                placeholder="https://linkedin.com/company/..."
                defaultValue={initial.linkedinUrl}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Business Address
              </label>
              <input
                name="address"
                defaultValue={initial.address}
                className={inputCls}
              />
            </div>
          </div>
        </Card>

        {/* Section 2: Firmographics & Capabilities */}
        <Card>
          <h2 className="mb-4 font-display text-lg font-bold text-white">
            2. Capabilities, Scale &amp; Geographic Reach
          </h2>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Industry
              </label>
              <input
                name="industry"
                defaultValue={initial.industry}
                placeholder="Construction, Technology, Advisory..."
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Business Size
              </label>
              <select
                name="businessSize"
                defaultValue={initial.businessSize || "2_10"}
                className={inputCls}
              >
                <option value="solo">Solo Founder / Executive</option>
                <option value="2_10">2–10 Employees</option>
                <option value="11_50">11–50 Employees</option>
                <option value="51_200">51–200 Employees</option>
                <option value="201_500">201–500 Employees</option>
                <option value="500_plus">500+ Employees</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Years in Business
              </label>
              <input
                type="number"
                name="yearsInBusiness"
                min="0"
                defaultValue={initial.yearsInBusiness}
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Headquarters City
              </label>
              <input
                name="headquartersCity"
                defaultValue={initial.headquartersCity || "Dallas-Fort Worth"}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                State
              </label>
              <input
                name="headquartersState"
                defaultValue={initial.headquartersState || "TX"}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Geographic Service Areas (comma-separated)
              </label>
              <input
                name="serviceAreas"
                defaultValue={initial.serviceAreas}
                placeholder="Dallas-Fort Worth, Texas, National"
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Core Capabilities (comma-separated — powers Matchmaking)
              </label>
              <input
                name="coreCapabilities"
                defaultValue={initial.coreCapabilities}
                placeholder="Commercial Electrical, Estimating, Cloud Security, CFO Advisory"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Products &amp; Services (comma-separated)
              </label>
              <input
                name="productsServices"
                defaultValue={initial.productsServices}
                placeholder="Design-Build, Managed IT, Fractional Compliance"
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Target Customers (comma-separated)
              </label>
              <input
                name="targetCustomers"
                defaultValue={initial.targetCustomers}
                placeholder="Municipalities, Prime Contractors, Mid-Market Enterprises"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Business Objectives (comma-separated)
              </label>
              <input
                name="businessObjectives"
                defaultValue={initial.businessObjectives}
                placeholder="Expand DFW Enterprise Pipeline, Secure Subcontracts"
                className={inputCls}
              />
            </div>
          </div>
        </Card>

        {/* Section 3: GovCon, NAICS, AI Readiness & Matchmaking Preferences */}
        <Card>
          <h2 className="mb-4 font-display text-lg font-bold text-white">
            3. Procurement Readiness, AI Maturity &amp; Partnership Matching
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                NAICS Codes (comma-separated)
              </label>
              <input
                name="naicsCodes"
                defaultValue={initial.naicsCodes}
                placeholder="236220, 541512, 541611"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Government Contracting Experience
              </label>
              <select
                name="govconExperience"
                defaultValue={initial.govconExperience}
                className={inputCls}
              >
                <option value="none">Not Currently Active</option>
                <option value="exploring">Exploring GovCon Readiness</option>
                <option value="subcontractor">Active Subcontractor</option>
                <option value="prime_contractor">Active Prime Contractor</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Certifications (comma-separated)
              </label>
              <input
                name="certifications"
                defaultValue={initial.certifications}
                placeholder="Texas HUB, 8(a), WOSB, SDVOSB, MBE, ISO 27001"
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Capability Statement Link (PDF or Document Vault URL)
              </label>
              <input
                name="capabilityStatementUrl"
                defaultValue={initial.capabilityStatementUrl}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                AI Readiness Stage
              </label>
              <select
                name="aiReadinessLevel"
                defaultValue={initial.aiReadinessLevel}
                className={inputCls}
              >
                <option value="unassessed">Not Yet Assessed</option>
                <option value="exploring">Exploring Use Cases &amp; Governance</option>
                <option value="piloting">Piloting Departmental AI Tools</option>
                <option value="operational">Operationalized Across Workflows</option>
                <option value="ai_native">AI-Native Organization</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Partnership Interests (comma-separated)
              </label>
              <input
                name="partnershipInterests"
                defaultValue={initial.partnershipInterests}
                placeholder="Subcontracting, Joint Ventures, Referral Exchange"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Current Business Challenges (comma-separated)
              </label>
              <input
                name="businessChallenges"
                defaultValue={initial.businessChallenges}
                placeholder="Proposal Capacity, Bonding, Lead Generation"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Technology &amp; Automation Needs (comma-separated)
              </label>
              <input
                name="technologyNeeds"
                defaultValue={initial.technologyNeeds}
                placeholder="CRM Automation, AI Workflow Agents, Cybersecurity"
                className={inputCls}
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Collaboration Preferences
            </label>
            <input
              name="collaborationPrefs"
              defaultValue={initial.collaborationPrefs}
              placeholder="Executive 1:1 Introductions, Co-Bidding Teams, Advisory Roundtables"
              className={inputCls}
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-6 text-xs text-slate-200">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="openToIntroductions"
                defaultChecked={initial.openToIntroductions}
                className="accent-[#22C8E5]"
              />
              <span>Include our organization in Strategic Matchmaking recommendations</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="allowDirectMessages"
                defaultChecked={initial.allowDirectMessages}
                className="accent-[#22C8E5]"
              />
              <span>Allow direct messages from verified Alliance Members</span>
            </label>
          </div>

          {state?.error && (
            <p className="mt-4 text-sm text-rose-400">{state.error}</p>
          )}
          {state?.success && (
            <p className="mt-4 text-sm text-emerald-300">
              Intelligent Business Profile saved and matchmaking signals updated.
            </p>
          )}

          <div className="mt-5">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving Intelligence Profile..." : "Save Business Intelligence Profile"}
            </Button>
          </div>
        </Card>
      </form>

      {/* Section 4: Authorized Business Representatives */}
      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          4. Authorized Business Representatives
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Multiple executives or team leads from {initial.businessName} can be authorized under your company membership.
        </p>

        <div className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10 bg-obsidian/60">
          {representatives.map((rep) => (
            <div
              key={rep.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
            >
              <div>
                <span className="font-semibold text-white">{rep.full_name}</span>
                {rep.title && <span className="text-slate-400"> · {rep.title}</span>}
                <div className="text-slate-400">{rep.email}</div>
              </div>
              <Badge tone={rep.rep_role === "primary" ? "cyan" : "muted"}>
                {rep.rep_role.toUpperCase()}
              </Badge>
            </div>
          ))}
          {representatives.length === 0 && (
            <div className="px-4 py-4 text-xs text-slate-400">
              Primary account contact active ({initial.contactName} · {initial.email}).
            </div>
          )}
        </div>

        {initial.canManageReps && (
          <form action={repAction} className="mt-5 grid gap-3 sm:grid-cols-4">
            <input
              name="fullName"
              required
              placeholder="Representative Name"
              className={inputCls}
            />
            <input
              name="title"
              placeholder="Executive Title"
              className={inputCls}
            />
            <input
              type="email"
              name="email"
              required
              placeholder="rep@company.com"
              className={inputCls}
            />
            <Button type="submit" disabled={repPending} variant="outline" size="sm">
              {repPending ? "Adding..." : "Add Representative"}
            </Button>
            {repState?.error && (
              <p className="col-span-full text-xs text-rose-400">{repState.error}</p>
            )}
            {repState?.success && (
              <p className="col-span-full text-xs text-emerald-300">
                Authorized representative added.
              </p>
            )}
          </form>
        )}
      </Card>
    </div>
  );
}
