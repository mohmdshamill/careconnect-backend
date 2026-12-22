import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export const doctorModel = {
  findBookable: (id: string) =>
    prisma.doctor.findFirst({
      where: { id, isActive: true, hospital: { status: "VERIFIED" } },
      include: { hospital: true, schedules: true },
    }),
  findOwned: (id: string, ownerId: string) => prisma.doctor.findFirst({ where: { id, hospital: { ownerId } } }),
  create: (data: Prisma.DoctorUncheckedCreateInput | Prisma.DoctorCreateInput) => prisma.doctor.create({ data }),
  update: (id: string, data: Prisma.DoctorUpdateInput) => prisma.doctor.update({ where: { id }, data }),
  findByUser: (userId: string) => prisma.doctor.findUnique({ where: { userId }, include: { hospital: true, schedules: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] } } }),
  sessions: (doctorId: string, date: string) =>
    prisma.tokenSession.findMany({
      where: { doctorId, date },
      orderBy: { startTime: "asc" },
      include: {
        bookings: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { tokenNumber: "asc" },
          include: { payment: true, patient: { select: { phone: true, email: true } } },
        },
      },
    }),
  findBooking: (id: string, doctorId: string) =>
    prisma.booking.findFirst({ where: { id, session: { doctorId } }, include: { session: true } }),
  /** Marks a paid token and moves the queue's "now serving" number forward. */
  markBooking: (id: string, sessionId: string, tokenNumber: number, status: "COMPLETED" | "NO_SHOW") =>
    prisma.$transaction([
      prisma.booking.update({ where: { id }, data: { status } }),
      prisma.tokenSession.updateMany({
        where: { id: sessionId, currentToken: { lt: tokenNumber } },
        data: { currentToken: tokenNumber },
      }),
    ]),
  addSchedule: (data: Prisma.DoctorScheduleUncheckedCreateInput) => prisma.doctorSchedule.create({ data }),
  removeSchedule: (id: string, doctorId: string) => prisma.doctorSchedule.deleteMany({ where: { id, doctorId } }),
};
