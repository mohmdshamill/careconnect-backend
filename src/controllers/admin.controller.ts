import type { Request, Response } from "express";
import type { Role, VerifyStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { modelInfo, trainWaitingModel } from "../ml/waitingTime";
import { bookingModel } from "../models/booking.model";
import { homeCareModel } from "../models/homecare.model";
import { notificationModel } from "../models/notification.model";
import { userModel } from "../models/user.model";
import { addDays, toDateKey } from "../utils/date";
import { badRequest, notFound, param, query } from "../utils/http";
import { bookingView } from "../views/booking.view";
import { userView } from "../views/user.view";
import { visitView } from "../views/visit.view";

export async function stats(_req: Request, res: Response) {
  const since = addDays(new Date(), -13);
  since.setHours(0, 0, 0, 0);
  const [users, hospitals, pharmacies, providers, bookings, visits, revenue, refunds, recent, bookingStatus, visitStatus] =
    await Promise.all([
      prisma.user.groupBy({ by: ["role"], _count: true }),
      prisma.hospital.groupBy({ by: ["status"], _count: true }),
      prisma.pharmacy.groupBy({ by: ["status"], _count: true }),
      prisma.careProvider.groupBy({ by: ["status"], _count: true }),
      prisma.booking.count({ where: { payment: { isNot: null } } }),
      prisma.homeVisitRequest.count(),
      prisma.payment.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { status: "REFUNDED" }, _sum: { amount: true } }),
      prisma.booking.findMany({
        where: { createdAt: { gte: since }, payment: { isNot: null } },
        select: { createdAt: true },
      }),
      prisma.booking.groupBy({ by: ["status"], _count: true }),
      prisma.homeVisitRequest.groupBy({ by: ["status"], _count: true }),
    ]);

  const tally = <T extends { _count: number }>(rows: T[], key: keyof T) =>
    Object.fromEntries(rows.map((r) => [String(r[key]), r._count]));

  res.json({
    users: tally(users, "role"),
    providers: {
      hospitals: tally(hospitals, "status"),
      pharmacies: tally(pharmacies, "status"),
      homeCare: tally(providers, "status"),
    },
    bookings,
    homeVisits: visits,
    revenue: revenue._sum.amount ?? 0,
    refunded: refunds._sum.amount ?? 0,
    daily: Array.from({ length: 14 }, (_, i) => {
      const date = toDateKey(addDays(since, i));
      return { date, bookings: recent.filter((b) => toDateKey(b.createdAt) === date).length };
    }),
    bookingStatus: tally(bookingStatus, "status"),
    visitStatus: tally(visitStatus, "status"),
  });
}

export async function users(req: Request, res: Response) {
  const q = query(req, "q");
  const role = query(req, "role");
  if (role && !["PATIENT", "HOSPITAL", "PHARMACY", "PROVIDER", "DOCTOR", "ADMIN"].includes(role)) throw badRequest("Unknown role");
  const list = await userModel.list({
    role: (role as Role) || undefined,
    OR: q ? [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] : undefined,
  });
  res.json(list.map(userView));
}

export async function setUserStatus(req: Request, res: Response) {
  const id = param(req, "id");
  if (id === req.user!.id) throw badRequest("You cannot deactivate your own account");
  res.json(userView(await userModel.update(id, { isActive: req.body.isActive })));
}

const include = { owner: { select: { name: true, email: true } } };
const orderBy = { createdAt: "desc" as const };
const KINDS = {
  hospitals: {
    list: (status?: VerifyStatus) => prisma.hospital.findMany({ where: { status }, include, orderBy }),
    setStatus: (id: string, status: VerifyStatus) => prisma.hospital.update({ where: { id }, data: { status } }),
  },
  pharmacies: {
    list: (status?: VerifyStatus) => prisma.pharmacy.findMany({ where: { status }, include, orderBy }),
    setStatus: (id: string, status: VerifyStatus) => prisma.pharmacy.update({ where: { id }, data: { status } }),
  },
  "home-care": {
    list: (status?: VerifyStatus) => prisma.careProvider.findMany({ where: { status }, include, orderBy }),
    setStatus: (id: string, status: VerifyStatus) => prisma.careProvider.update({ where: { id }, data: { status } }),
  },
};

function kindOf(req: Request) {
  const kind = param(req, "kind");
  if (!Object.hasOwn(KINDS, kind)) throw notFound("Provider type");
  return KINDS[kind as keyof typeof KINDS];
}

export async function providers(req: Request, res: Response) {
  const status = query(req, "status");
  if (status && !["PENDING", "VERIFIED", "REJECTED"].includes(status)) throw badRequest("Unknown status");
  res.json(await kindOf(req).list((status as VerifyStatus) || undefined));
}

export async function verify(req: Request, res: Response) {
  const record = await kindOf(req).setStatus(param(req, "id"), req.body.status);
  await notificationModel.create(record.ownerId, "Verification update", `${record.name} is now ${record.status.toLowerCase()}.`, "/partner");
  res.json(record);
}

export async function bookings(_req: Request, res: Response) {
  res.json((await bookingModel.listAll()).map(bookingView));
}
export async function payments(_req: Request, res: Response) {
  const list = await prisma.payment.findMany({
    orderBy: { paidAt: "desc" },
    take: 500,
    include: { booking: { include: { session: { include: { doctor: { include: { hospital: true } } } } } } },
  });
  res.json(
    list.map((p) => ({
      id: p.id,
      reference: p.reference,
      amount: p.amount,
      method: p.method,
      status: p.status,
      paidAt: p.paidAt,
      refundedAt: p.refundedAt,
      bookingCode: p.booking.code,
      patientName: p.booking.patientName,
      doctor: p.booking.session.doctor.name,
      hospital: p.booking.session.doctor.hospital.name,
    })),
  );
}
export async function homeVisits(_req: Request, res: Response) {
  res.json((await homeCareModel.listVisits({})).map(visitView));
}

export async function bookingsCsv(_req: Request, res: Response) {
  // Prefix formula characters so spreadsheet apps treat user text as text.
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
  };
  const rows = (await bookingModel.listAll())
    .map(bookingView)
    .map((b) =>
      [b.code, b.date, b.startTime, b.tokenNumber, b.patientName, b.doctor.name, b.hospital.name, b.status, b.payment?.amount ?? "", b.payment?.status ?? ""]
        .map(cell)
        .join(","),
    );
  res
    .attachment("careconnect-bookings.csv")
    .send(["Code,Date,Session,Token,Patient,Doctor,Hospital,Status,Amount,Payment", ...rows].join("\n"));
}

export async function mlInfo(_req: Request, res: Response) {
  res.json(modelInfo());
}
export async function retrain(_req: Request, res: Response) {
  res.json(await trainWaitingModel());
}
