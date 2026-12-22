import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

const activeDoctors = {
  where: { isActive: true },
  include: { schedules: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] } },
  orderBy: { name: "asc" },
} satisfies Prisma.Hospital$doctorsArgs;

export const hospitalModel = {
  searchVerified: (q: string, city: string, specialization: string) =>
    prisma.hospital.findMany({
      where: {
        status: "VERIFIED",
        city: city ? { contains: city, mode: "insensitive" } : undefined,
        doctors: specialization
          ? { some: { isActive: true, specialization: { equals: specialization, mode: "insensitive" } } }
          : undefined,
        OR: q
          ? [
              { name: { contains: q, mode: "insensitive" } },
              { doctors: { some: { isActive: true, name: { contains: q, mode: "insensitive" } } } },
              { doctors: { some: { isActive: true, specialization: { contains: q, mode: "insensitive" } } } },
            ]
          : undefined,
      },
      include: { doctors: activeDoctors },
      orderBy: { name: "asc" },
      take: 60,
    }),
  specializations: () =>
    prisma.doctor.findMany({
      where: { isActive: true, hospital: { status: "VERIFIED" } },
      distinct: ["specialization"],
      select: { specialization: true },
      orderBy: { specialization: "asc" },
    }),
  findVerified: (id: string) =>
    prisma.hospital.findFirst({ where: { id, status: "VERIFIED" }, include: { doctors: activeDoctors } }),
  findByOwner: (ownerId: string) =>
    prisma.hospital.findUnique({
      where: { ownerId },
      include: {
        doctors: {
          include: { ...activeDoctors.include, user: { select: { email: true, phone: true } } },
          orderBy: { name: "asc" },
        },
      },
    }),
  upsertForOwner: (ownerId: string, data: Omit<Prisma.HospitalUncheckedCreateInput, "ownerId">) =>
    prisma.hospital.upsert({ where: { ownerId }, create: { ...data, ownerId }, update: data }),
};
