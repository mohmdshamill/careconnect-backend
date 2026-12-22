import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export const visitInclude = {
  provider: true,
  patient: { select: { name: true, phone: true } },
} satisfies Prisma.HomeVisitRequestInclude;

export type VisitWithDetails = Prisma.HomeVisitRequestGetPayload<{ include: typeof visitInclude }>;

export const homeCareModel = {
  listVerifiedProviders: (city: string, service: string) =>
    prisma.careProvider.findMany({
      where: {
        status: "VERIFIED",
        city: city ? { contains: city, mode: "insensitive" } : undefined,
        services: service ? { has: service } : undefined,
      },
      orderBy: { name: "asc" },
    }),
  findProvider: (id: string) => prisma.careProvider.findFirst({ where: { id, status: "VERIFIED" } }),
  findProviderByOwner: (ownerId: string) => prisma.careProvider.findUnique({ where: { ownerId } }),
  upsertProvider: (ownerId: string, data: Omit<Prisma.CareProviderUncheckedCreateInput, "ownerId">) =>
    prisma.careProvider.upsert({ where: { ownerId }, create: { ...data, ownerId }, update: data }),
  createVisit: (data: Prisma.HomeVisitRequestUncheckedCreateInput) =>
    prisma.homeVisitRequest.create({ data, include: visitInclude }),
  findVisit: (id: string) => prisma.homeVisitRequest.findUnique({ where: { id }, include: visitInclude }),
  listVisits: (where: Prisma.HomeVisitRequestWhereInput) =>
    prisma.homeVisitRequest.findMany({ where, include: visitInclude, orderBy: { createdAt: "desc" }, take: 500 }),
  updateVisit: (id: string, data: Prisma.HomeVisitRequestUpdateInput) =>
    prisma.homeVisitRequest.update({ where: { id }, data, include: visitInclude }),
};
