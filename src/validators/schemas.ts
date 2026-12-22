import { z } from "zod";

const text = (max = 120) => z.string().trim().min(1, "is required").max(max);
const optional = (max = 500) => z.string().trim().max(max).optional();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be a time like 09:30");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-01-31");
const phone = z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, "must be a valid phone number");
const lat = z.number().min(-90).max(90).nullish();
const lng = z.number().min(-180).max(180).nullish();
const email = z.string().trim().toLowerCase().email("must be a valid email");

export const registerSchema = z.object({
  name: text(80),
  email,
  phone,
  password: z.string().min(8, "must be at least 8 characters").max(72),
  // ADMIN is deliberately absent: admins are only created by the seed script.
  role: z.enum(["PATIENT", "HOSPITAL", "PHARMACY", "PROVIDER"]).default("PATIENT"),
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(72) });
export const profileSchema = z.object({ name: text(80), phone });

export const hospitalSchema = z.object({
  name: text(),
  description: optional(),
  address: text(250),
  city: text(60),
  phone,
  latitude: lat,
  longitude: lng,
});
export const doctorSchema = z.object({
  name: text(80),
  specialization: text(60),
  qualification: optional(120),
  fee: z.number().int().min(0).max(100000),
  avgConsultMinutes: z.number().int().min(2).max(120),
  delayMinutes: z.number().int().min(0).max(300).default(0),
  isActive: z.boolean().default(true),
  // The doctor's own login. Required when adding a doctor, optional when editing.
  email: email.optional(),
  phone: phone.optional(),
  password: z.string().min(8, "must be at least 8 characters").max(72).optional(),
});
export const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8, "must be at least 8 characters").max(72),
});
export const scheduleSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
    maxTokens: z.number().int().min(1).max(200),
  })
  .refine((s) => s.startTime < s.endTime, { message: "End time must be after start time", path: ["endTime"] });

export const bookingSchema = z.object({
  doctorId: text(),
  scheduleId: text(),
  date,
  patientName: text(80),
});
// Simulated payment: no card or bank details are ever accepted.
export const paySchema = z.object({ method: z.enum(["UPI", "CARD", "NET_BANKING"]) });

export const pharmacySchema = z.object({
  name: text(),
  address: text(250),
  city: text(60),
  phone,
  openTime: time,
  closeTime: time,
  latitude: lat,
  longitude: lng,
});
export const stockSchema = z.object({
  name: text(100),
  genericName: z.string().trim().max(100).default(""),
  form: text(40),
  strength: z.string().trim().max(40).default(""),
  status: z.enum(["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]),
  price: z.number().min(0).max(1000000).nullish(),
});

export const providerSchema = z.object({
  name: text(),
  description: optional(),
  city: text(60),
  phone,
  services: z.array(text(60)).min(1, "Choose at least one service").max(12),
});
export const homeVisitSchema = z.object({
  providerId: text(),
  service: text(60),
  date,
  time,
  address: text(250),
  city: text(60),
  latitude: lat,
  longitude: lng,
  notes: optional(),
});
export const visitStatusSchema = z.object({
  status: z.enum(["ACCEPTED", "ON_THE_WAY", "IN_PROGRESS", "COMPLETED", "REJECTED"]),
});

export const verifySchema = z.object({ status: z.enum(["VERIFIED", "REJECTED", "PENDING"]) });
export const userStatusSchema = z.object({ isActive: z.boolean() });

export const chatSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(20),
});

export const markSchema = z.object({ outcome: z.enum(["COMPLETED", "NO_SHOW"]) });
