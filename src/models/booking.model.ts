import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export const bookingInclude = {
  payment: true,
  session: { include: { doctor: { include: { hospital: true } } } },
} satisfies Prisma.BookingInclude;

export type BookingWithDetails = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/** Unpaid tokens are released after this long. */
export const HOLD_MINUTES = 10;

export const bookingModel = {
  releaseExpiredHolds: () =>
    prisma.booking.updateMany({
      where: { status: "PENDING_PAYMENT", createdAt: { lt: new Date(Date.now() - HOLD_MINUTES * 60000) } },
      data: { status: "CANCELLED", slotKey: null, patientKey: null },
    }),
  findById: (id: string) => prisma.booking.findUnique({ where: { id }, include: bookingInclude }),
  listForPatient: (patientId: string) =>
    prisma.booking.findMany({ where: { patientId }, include: bookingInclude, orderBy: { createdAt: "desc" } }),
  listAll: () => prisma.booking.findMany({ include: bookingInclude, orderBy: { createdAt: "desc" }, take: 500 }),
  countAhead: (sessionId: string, tokenNumber: number) =>
    prisma.booking.count({
      where: { sessionId, tokenNumber: { lt: tokenNumber }, status: { in: ["CONFIRMED", "IN_CONSULTATION"] } },
    }),
  findSession: (doctorId: string, date: string, startTime: string) =>
    prisma.tokenSession.findUnique({
      where: { doctorId_date_startTime: { doctorId, date, startTime } },
      include: { bookings: { where: { slotKey: { not: null } }, select: { tokenNumber: true, status: true } } },
    }),
};
