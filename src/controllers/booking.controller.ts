import type { Request, Response } from "express";
import { bookingModel } from "../models/booking.model";
import * as bookings from "../services/booking.service";
import { param } from "../utils/http";
import { bookingView } from "../views/booking.view";

export async function create(req: Request, res: Response) {
  res.status(201).json(bookingView(await bookings.createBooking(req.user!.id, req.body)));
}
export async function listMine(req: Request, res: Response) {
  await bookingModel.releaseExpiredHolds();
  res.json((await bookingModel.listForPatient(req.user!.id)).map(bookingView));
}
export async function show(req: Request, res: Response) {
  const booking = await bookings.getBookingFor(param(req, "id"), req.user!);
  res.json({ ...bookingView(booking), estimate: await bookings.bookingEstimate(booking) });
}
export async function pay(req: Request, res: Response) {
  res.json(bookingView(await bookings.payBooking(param(req, "id"), req.user!.id, req.body.method)));
}
export async function cancel(req: Request, res: Response) {
  res.json(bookingView(await bookings.cancelBooking(param(req, "id"), req.user!.id)));
}
