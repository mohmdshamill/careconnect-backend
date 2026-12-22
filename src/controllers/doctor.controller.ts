import type { Request, Response } from "express";
import { doctorModel } from "../models/doctor.model";
import { toDateKey } from "../utils/date";
import { badRequest, notFound, param, query } from "../utils/http";

async function ownRecord(req: Request) {
  const doctor = await doctorModel.findByUser(req.user!.id);
  if (!doctor) throw notFound("Doctor profile");
  return doctor;
}

export async function me(req: Request, res: Response) {
  const { userId, ...doctor } = await ownRecord(req);
  const { ownerId, ...hospital } = doctor.hospital;
  res.json({ ...doctor, hospital });
}

/** Who has booked this doctor on a date, with payment details. */
export async function sessions(req: Request, res: Response) {
  const doctor = await ownRecord(req);
  const list = await doctorModel.sessions(doctor.id, query(req, "date") || toDateKey());
  res.json(
    list.map((s) => ({
      id: s.id,
      startTime: s.startTime,
      endTime: s.endTime,
      maxTokens: s.maxTokens,
      currentToken: s.currentToken,
      bookings: s.bookings.map((b) => ({
        id: b.id,
        code: b.code,
        tokenNumber: b.tokenNumber,
        patientName: b.patientName,
        phone: b.patient.phone,
        email: b.patient.email,
        status: b.status,
        payment: b.payment && {
          amount: b.payment.amount,
          method: b.payment.method,
          status: b.payment.status,
          reference: b.payment.reference,
        },
      })),
    })),
  );
}

/** The doctor marks a token as seen or missed. Either mark can be corrected later. */
export async function mark(req: Request, res: Response) {
  const doctor = await ownRecord(req);
  const booking = await doctorModel.findBooking(param(req, "id"), doctor.id);
  if (!booking) throw notFound("Booking");
  if (booking.status === "PENDING_PAYMENT" || booking.status === "CANCELLED") {
    throw badRequest("Only paid bookings can be marked");
  }
  if (booking.session.date > toDateKey()) throw badRequest("You can't mark a future date");
  await doctorModel.markBooking(booking.id, booking.sessionId, booking.tokenNumber, req.body.outcome);
  res.status(204).end();
}

export async function addSchedule(req: Request, res: Response) {
  const doctor = await ownRecord(req);
  res.status(201).json(await doctorModel.addSchedule({ ...req.body, doctorId: doctor.id }));
}

export async function removeSchedule(req: Request, res: Response) {
  const doctor = await ownRecord(req);
  const { count } = await doctorModel.removeSchedule(param(req, "id"), doctor.id);
  if (!count) throw notFound("Schedule");
  res.status(204).end();
}
