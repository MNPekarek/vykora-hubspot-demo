/**
 * Everything client-specific lives here: brand, services, copy.
 * Re-skinning the demo for a real business means editing this file,
 * not the integration code.
 */

export const brand = {
  name: "Harbor & Pine",
  tagline: "Operations, finance and growth support for small and mid-sized businesses.",
  note: "Fictional company used for a HubSpot integration demo.",
};

export interface ServiceOption {
  id: string;
  label: string;
  description: string;
  /** Used as the deal amount in HubSpot (USD, monthly). */
  estimatedValue: number;
}

export const services = [
  {
    id: "bookkeeping",
    label: "Bookkeeping & accounting",
    description: "Monthly reconciliations, financial statements and close.",
    estimatedValue: 900,
  },
  {
    id: "payroll",
    label: "Payroll & HR operations",
    description: "Payroll runs, onboarding paperwork and compliance calendars.",
    estimatedValue: 700,
  },
  {
    id: "web",
    label: "Website & integrations",
    description: "A fast website connected to your CRM and the tools you already use.",
    estimatedValue: 2500,
  },
  {
    id: "marketing",
    label: "Marketing operations",
    description: "Campaigns, lead routing and reporting set up in your CRM.",
    estimatedValue: 1500,
  },
] as const satisfies readonly ServiceOption[];

export type ServiceId = (typeof services)[number]["id"];
export const serviceIds = services.map((s) => s.id) as [ServiceId, ...ServiceId[]];

export const timelines = [
  { id: "asap", label: "As soon as possible" },
  { id: "1-3-months", label: "In 1–3 months" },
  { id: "exploring", label: "Just exploring" },
] as const;
export type TimelineId = (typeof timelines)[number]["id"];
export const timelineIds = timelines.map((t) => t.id) as [TimelineId, ...TimelineId[]];

export const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
  "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa",
  "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
  "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
  "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
] as const;

export function serviceById(id: string): ServiceOption | undefined {
  return services.find((s) => s.id === id);
}

export function timelineLabel(id: string): string {
  return timelines.find((t) => t.id === id)?.label ?? id;
}
