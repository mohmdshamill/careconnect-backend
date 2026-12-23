import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export const pharmacyModel = {
  listVerified: (city: string) =>
    prisma.pharmacy.findMany({
      where: { status: "VERIFIED", city: city ? { contains: city, mode: "insensitive" } : undefined },
      take: 100,
    }),
  findVerified: (id: string) =>
    prisma.pharmacy.findFirst({
      where: { id, status: "VERIFIED" },
      include: { stock: { include: { medicine: true }, orderBy: { medicine: { name: "asc" } } } },
    }),
  findByOwner: (ownerId: string) =>
    prisma.pharmacy.findUnique({
      where: { ownerId },
      include: { stock: { include: { medicine: true }, orderBy: { medicine: { name: "asc" } } } },
    }),
  upsertForOwner: (ownerId: string, data: Omit<Prisma.PharmacyUncheckedCreateInput, "ownerId">) =>
    prisma.pharmacy.upsert({ where: { ownerId }, create: { ...data, ownerId }, update: data }),
};

export const medicineModel = {
  searchStock: (q: string, city: string) =>
    prisma.medicineStock.findMany({
      where: {
        pharmacy: { status: "VERIFIED", city: city ? { contains: city, mode: "insensitive" } : undefined },
        medicine: {
          OR: [{ name: { contains: q, mode: "insensitive" } }, { genericName: { contains: q, mode: "insensitive" } }],
        },
      },
      include: { medicine: true, pharmacy: true },
      take: 200,
    }),
  suggest: (q: string) =>
    prisma.medicine.findMany({
      where: { name: { contains: q, mode: "insensitive" }, stock: { some: { pharmacy: { status: "VERIFIED" } } } },
      orderBy: { name: "asc" },
      take: 8,
    }),
  findOrCreate: (data: { name: string; genericName: string; form: string; strength: string }) =>
    prisma.medicine.upsert({
      where: { name_form_strength: { name: data.name, form: data.form, strength: data.strength } },
      create: data,
      update: data.genericName ? { genericName: data.genericName } : {},
    }),
  saveStock: (pharmacyId: string, medicineId: string, status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK", price: number | null) =>
    prisma.medicineStock.upsert({
      where: { pharmacyId_medicineId: { pharmacyId, medicineId } },
      create: { pharmacyId, medicineId, status, price },
      update: { status, price },
    }),
  removeStock: (id: string, ownerId: string) =>
    prisma.medicineStock.deleteMany({ where: { id, pharmacy: { ownerId } } }),
};
