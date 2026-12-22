import type { Request, Response } from "express";
import type { Prisma, VisitStatus } from "@prisma/client";
import { homeCareModel, type VisitWithDetails } from "../models/homecare.model";
import { notificationModel } from "../models/notification.model";
import { addDays, atTime, toDateKey } from "../utils/date";
import { makeCode } from "../utils/code";
import { badRequest, conflict, notFound, param, query } from "../utils/http";
import { visitView } from "../views/visit.view";

const NEXT_STEPS: Record<VisitStatus, VisitStatus[]> = {
  REQUESTED: ["ACCEPTED", "REJECTED"],
  ACCEPTED: ["ON_THE_WAY", "REJECTED"],
  ON_THE_WAY: ["IN_PROGRESS"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};

const withEvent = (visit: VisitWithDetails, status: VisitStatus) => ({
  status,
  history: [...(visit.history as Prisma.JsonArray), { status, at: new Date().toISOString() }],
});

export async function providers(req: Request, res: Response) {
  const list = await homeCareModel.listVerifiedProviders(query(req, "city"), query(req, "service"));
  res.json(list.map(({ ownerId, ...p }) => p));
}

export async function request(req: Request, res: Response) {
  const body = req.body;
  const provider = await homeCareModel.findProvider(body.providerId);
  if (!provider) throw notFound("Provider");
  if (!provider.services.includes(body.service)) throw badRequest("This provider does not offer that service");
  const when = atTime(body.date, body.time);
  if (Number.isNaN(when.getTime()) || when < new Date() || body.date > toDateKey(addDays(new Date(), 30))) {
    throw badRequest("Choose a future date and time within 30 days");
  }

  const visit = await homeCareModel.createVisit({
    ...body,
    code: makeCode("HV"),
    patientId: req.user!.id,
    history: [{ status: "REQUESTED", at: new Date().toISOString() }],
  });
  await notificationModel.create(provider.ownerId, "New home visit request", `${body.service} on ${body.date} at ${body.time}.`, "/partner");
  await notificationModel.create(req.user!.id, "Home visit requested", `${provider.name} has received your ${body.service} request.`, "/bookings");
  res.status(201).json(visitView(visit));
}

export async function listMine(req: Request, res: Response) {
  res.json((await homeCareModel.listVisits({ patientId: req.user!.id })).map(visitView));
}

export async function cancel(req: Request, res: Response) {
  const visit = await homeCareModel.findVisit(param(req, "id"));
  if (!visit || visit.patientId !== req.user!.id) throw notFound("Request");
  if (!["REQUESTED", "ACCEPTED"].includes(visit.status)) throw conflict("This visit can no longer be cancelled");
  const updated = await homeCareModel.updateVisit(visit.id, withEvent(visit, "CANCELLED"));
  await notificationModel.create(visit.provider.ownerId, "Home visit cancelled", `${visit.code} was cancelled by the patient.`, "/partner");
  await notificationModel.create(visit.patientId, "Home visit cancelled", `Your ${visit.service} request was cancelled.`, "/bookings");
  res.json(visitView(updated));
}

// Provider account
export async function myProfile(req: Request, res: Response) {
  res.json(await homeCareModel.findProviderByOwner(req.user!.id));
}
export async function saveProfile(req: Request, res: Response) {
  res.json(await homeCareModel.upsertProvider(req.user!.id, req.body));
}
export async function assigned(req: Request, res: Response) {
  res.json((await homeCareModel.listVisits({ provider: { ownerId: req.user!.id } })).map(visitView));
}
export async function updateStatus(req: Request, res: Response) {
  const visit = await homeCareModel.findVisit(param(req, "id"));
  if (!visit || visit.provider.ownerId !== req.user!.id) throw notFound("Request");
  if (visit.provider.status !== "VERIFIED") throw conflict("Your account must be verified first");
  const status = req.body.status as VisitStatus;
  if (!NEXT_STEPS[visit.status].includes(status)) throw conflict("That status change is not allowed");
  const updated = await homeCareModel.updateVisit(visit.id, withEvent(visit, status));
  await notificationModel.create(
    visit.patientId,
    "Home visit update",
    `${visit.provider.name}: your ${visit.service} visit is now "${status.replaceAll("_", " ").toLowerCase()}".`,
    "/bookings",
  );
  res.json(visitView(updated));
}
