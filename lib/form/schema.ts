import { z } from "zod";
import { serviceIds, timelineIds, US_STATES } from "./config";

/** Shared by the browser (per-step validation) and the server (full re-validation). */

const name = z
  .string()
  .trim()
  .min(1, "Required")
  .max(80, "Too long");

export const contactStep = z.object({
  firstName: name,
  lastName: name,
  // Normalize first, then validate: " Ada@ACME.io " is the same contact as "ada@acme.io".
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email")),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
});

export const locationStep = z.object({
  state: z.enum(US_STATES, { error: "Choose a state" }),
  city: z.string().trim().min(1, "Required").max(80),
});

export const serviceStep = z.object({
  serviceId: z.enum(serviceIds, { error: "Choose a service" }),
  timeline: z.enum(timelineIds, { error: "Choose a timeline" }),
  message: z.string().trim().max(1000, "Keep it under 1000 characters").optional().or(z.literal("")),
});

export const submissionSchema = z.object({
  submissionId: z.uuid(),
  contact: contactStep,
  location: locationStep,
  service: serviceStep,
});

export type ContactStep = z.infer<typeof contactStep>;
export type LocationStep = z.infer<typeof locationStep>;
export type ServiceStep = z.infer<typeof serviceStep>;
export type Submission = z.infer<typeof submissionSchema>;
