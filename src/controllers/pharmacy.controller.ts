import type { Request, Response } from "express";
import { medicineModel, pharmacyModel } from "../models/pharmacy.model";
import { toTimeKey } from "../utils/date";
import { distanceKm } from "../utils/geo";
import { badRequest, notFound, param, query } from "../utils/http";

function isOpen(open: string, close: string) {
  const now = toTimeKey();
  if (open === close) return true; // 24 hours
  return open < close ? now >= open && now < close : now >= open || now < close; // overnight
}

function locate<
  T extends { ownerId: string; latitude: number | null; longitude: number | null; openTime: string; closeTime: string },
>({ ownerId, ...pharmacy }: T, req: Request) {
  const lat = parseFloat(query(req, "lat"));
  const lng = parseFloat(query(req, "lng"));
  const known = Number.isFinite(lat) && Number.isFinite(lng) && pharmacy.latitude != null && pharmacy.longitude != null;
  return {
    ...pharmacy,
    isOpen: isOpen(pharmacy.openTime, pharmacy.closeTime),
    distanceKm: known ? distanceKm(lat, lng, pharmacy.latitude!, pharmacy.longitude!) : null,
  };
}

const nearest = (a: { distanceKm: number | null }, b: { distanceKm: number | null }) =>
  (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9);

export async function nearby(req: Request, res: Response) {
  const list = await pharmacyModel.listVerified(query(req, "city"));
  res.json(list.map((p) => locate(p, req)).sort(nearest));
}

export async function show(req: Request, res: Response) {
  const pharmacy = await pharmacyModel.findVerified(param(req, "id"));
  if (!pharmacy) throw notFound("Pharmacy");
  const { stock, ...rest } = pharmacy;
  res.json({
    ...locate(rest, req),
    stock: stock.map((s) => ({ id: s.id, status: s.status, price: s.price, updatedAt: s.updatedAt, medicine: s.medicine })),
  });
}

export async function searchMedicine(req: Request, res: Response) {
  const q = query(req, "q");
  if (q.length < 2) throw badRequest("Type at least 2 letters of the medicine name");
  const rows = await medicineModel.searchStock(q, query(req, "city"));
  const results = rows.map((r) => ({
    id: r.id,
    status: r.status,
    price: r.price,
    reportedAt: r.updatedAt,
    medicine: r.medicine,
    pharmacy: locate(r.pharmacy, req),
  }));
  const rank = (s: string) => (s === "OUT_OF_STOCK" ? 1 : 0);
  res.json(results.sort((a, b) => rank(a.status) - rank(b.status) || nearest(a.pharmacy, b.pharmacy)));
}

export async function suggest(req: Request, res: Response) {
  const q = query(req, "q");
  res.json(q.length < 2 ? [] : await medicineModel.suggest(q));
}

export async function mine(req: Request, res: Response) {
  res.json(await pharmacyModel.findByOwner(req.user!.id));
}
export async function saveProfile(req: Request, res: Response) {
  res.json(await pharmacyModel.upsertForOwner(req.user!.id, req.body));
}
export async function saveStock(req: Request, res: Response) {
  const pharmacy = await pharmacyModel.findByOwner(req.user!.id);
  if (!pharmacy) throw badRequest("Add your pharmacy details first");
  const { status, price, ...medicine } = req.body;
  const record = await medicineModel.findOrCreate(medicine);
  res.json(await medicineModel.saveStock(pharmacy.id, record.id, status, price ?? null));
}
export async function removeStock(req: Request, res: Response) {
  const { count } = await medicineModel.removeStock(param(req, "id"), req.user!.id);
  if (!count) throw notFound("Stock entry");
  res.status(204).end();
}
