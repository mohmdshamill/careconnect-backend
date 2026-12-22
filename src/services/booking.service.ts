import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { predictWaitMinutes } from "../ml/waitingTime";
import { bookingModel, type BookingWithDetails } from "../models/booking.model";
import { doctorModel } from "../models/doctor.model";
import { notificationModel } from "../models/notification.model";
import { addDays, atTime, toDateKey, toTimeKey } from "../utils/date";
import { makeCode } from "../utils/code";
import { badRequest, conflict, forbidden, notFound } from "../utils/http";

export const BOOKING_WINDOW_DAYS = 14;

function assertBookableDate(date: string) {
  if (date < toDateKey() || date > toDateKey(addDays(new Date(), BOOKING_WINDOW_DAYS))) {
    throw badRequest(`Choose a date within the next ${BOOKING_WINDOW_DAYS} days`);
  }
}

const hasEnded = (date: string, endTime: string) => date === toDateKey() && endTime <= toTimeKey();
const weekday = (date: string) => atTime(date, "12:00").getDay();

function freeNumbers(maxTokens: number, currentToken: number, taken: Set<number>) {
  const free: number[] = [];
  for (let n = currentToken + 1; n <= maxTokens; n++) if (!taken.has(n)) free.push(n);
  return free;
}

/** Minutes of waiting and the clock time the patient is likely to be called. */
export function estimate(args: {
  date: string;
  startTime: string;
  patientsAhead: number;
  tokenNumber: number;
  avgConsultMinutes: number;
  doctorDelayMinutes: number;
}) {
  const start = atTime(args.date, args.startTime);
  const waitMinutes = predictWaitMinutes({ ...args, hourOfDay: start.getHours() });
  const from = Math.max(start.getTime(), Date.now());
  return {
    patientsAhead: args.patientsAhead,
    waitMinutes,
    expectedAt: new Date(from + waitMinutes * 60000).toISOString(),
  };
}

export async function availability(doctorId: string, date: string) {
  assertBookableDate(date);
  await bookingModel.releaseExpiredHolds();
  const doctor = await doctorModel.findBookable(doctorId);
  if (!doctor) throw notFound("Doctor");

  const schedules = doctor.schedules
    .filter((s) => s.dayOfWeek === weekday(date))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return Promise.all(
    schedules.map(async (s) => {
      const session = await bookingModel.findSession(doctorId, date, s.startTime);
      const max = session?.maxTokens ?? s.maxTokens;
      const current = session?.currentToken ?? 0;
      const taken = session?.bookings ?? [];
      const free = hasEnded(date, s.endTime)
        ? []
        : freeNumbers(max, current, new Set(taken.map((b) => b.tokenNumber)));
      const next = free[0] ?? null;
      return {
        scheduleId: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        maxTokens: max,
        availableTokens: free.length,
        bookedTokens: taken.length,
        takenNumbers: taken.map((b) => b.tokenNumber),
        freeNumbers: free,
        currentToken: current,
        nextToken: next,
        estimate: next
          ? estimate({
              date,
              startTime: s.startTime,
              patientsAhead: taken.filter(
                (b) => b.tokenNumber < next && ["CONFIRMED", "IN_CONSULTATION"].includes(b.status),
              ).length,
              tokenNumber: next,
              avgConsultMinutes: doctor.avgConsultMinutes,
              doctorDelayMinutes: doctor.delayMinutes,
            })
          : null,
      };
    }),
  );
}

export async function createBooking(
  patientId: string,
  input: { doctorId: string; scheduleId: string; date: string; patientName: string },
) {
  assertBookableDate(input.date);
  await bookingModel.releaseExpiredHolds();
  const doctor = await doctorModel.findBookable(input.doctorId);
  const schedule = doctor?.schedules.find((s) => s.id === input.scheduleId);
  if (!doctor || !schedule) throw notFound("Doctor schedule");
  if (schedule.dayOfWeek !== weekday(input.date)) throw badRequest("The doctor does not consult on that day");
  if (hasEnded(input.date, schedule.endTime)) throw badRequest("This session has already ended");

  // Two people can grab the same number at once; the unique slotKey rejects one and we retry.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const session = await prisma.tokenSession.upsert({
        where: { doctorId_date_startTime: { doctorId: doctor.id, date: input.date, startTime: schedule.startTime } },
        create: {
          doctorId: doctor.id,
          date: input.date,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          maxTokens: schedule.maxTokens,
        },
        update: {},
        include: { bookings: { where: { slotKey: { not: null } } } },
      });
      if (session.bookings.some((b) => b.patientId === patientId && b.patientKey)) {
        throw conflict("You already have a token in this session. See My bookings");
      }
      const [tokenNumber] = freeNumbers(
        session.maxTokens,
        session.currentToken,
        new Set(session.bookings.map((b) => b.tokenNumber)),
      );
      if (!tokenNumber) throw conflict("All tokens for this session are taken");

      const booking = await prisma.booking.create({
        data: {
          code: makeCode("CC"),
          sessionId: session.id,
          patientId,
          patientName: input.patientName,
          tokenNumber,
          slotKey: `${session.id}:${tokenNumber}`,
          patientKey: `${session.id}:${patientId}`,
        },
      });
      return (await bookingModel.findById(booking.id))!;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
      throw err;
    }
  }
  throw conflict("Tokens are being booked very quickly. Please try again");
}

export async function getBookingFor(id: string, user: { id: string; role: string }) {
  await bookingModel.releaseExpiredHolds();
  const booking = await bookingModel.findById(id);
  if (!booking) throw notFound("Booking");
  const isOwner = booking.patientId === user.id;
  const isHospital = booking.session.doctor.hospital.ownerId === user.id;
  if (!isOwner && !isHospital && user.role !== "ADMIN") throw forbidden();
  return booking;
}

export async function bookingEstimate(b: BookingWithDetails) {
  if (b.status !== "CONFIRMED" && b.status !== "PENDING_PAYMENT") return null;
  const { doctor } = b.session;
  if (b.session.date < toDateKey() || hasEnded(b.session.date, b.session.endTime)) return null;
  return estimate({
    date: b.session.date,
    startTime: b.session.startTime,
    patientsAhead: await bookingModel.countAhead(b.sessionId, b.tokenNumber),
    tokenNumber: b.tokenNumber,
    avgConsultMinutes: doctor.avgConsultMinutes,
    doctorDelayMinutes: doctor.delayMinutes,
  });
}

export async function payBooking(id: string, patientId: string, method: string) {
  await bookingModel.releaseExpiredHolds();
  const booking = await bookingModel.findById(id);
  if (!booking || booking.patientId !== patientId) throw notFound("Booking");

  await prisma.$transaction(async (tx) => {
    // Conditional update so a double click cannot pay twice.
    const { count } = await tx.booking.updateMany({
      where: { id, status: "PENDING_PAYMENT" },
      data: { status: "CONFIRMED" },
    });
    if (!count) throw conflict("This booking is no longer awaiting payment");
    await tx.payment.create({
      data: { bookingId: id, amount: booking.session.doctor.fee, method, reference: makeCode("PAY") },
    });
  });

  await notificationModel.create(
    patientId,
    "Token confirmed",
    `Token ${booking.tokenNumber} with ${booking.session.doctor.name} on ${booking.session.date} at ${booking.session.startTime}.`,
    `/bookings/${id}`,
  );
  return (await bookingModel.findById(id))!;
}

export async function cancelBooking(id: string, patientId: string) {
  const booking = await bookingModel.findById(id);
  if (!booking || booking.patientId !== patientId) throw notFound("Booking");
  if (booking.session.date < toDateKey()) throw badRequest("Past bookings cannot be cancelled");

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.booking.updateMany({
      where: { id, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } },
      data: { status: "CANCELLED", slotKey: null, patientKey: null },
    });
    if (!count) throw conflict("This booking can no longer be cancelled");
    await tx.payment.updateMany({
      where: { bookingId: id, status: "PAID" },
      data: { status: "REFUNDED", refundedAt: new Date() },
    });
  });

  await notificationModel.create(
    patientId,
    "Booking cancelled",
    `Token ${booking.tokenNumber} on ${booking.session.date} was cancelled.${booking.payment ? " Your payment is marked as refunded." : ""}`,
    `/bookings/${id}`,
  );
  return (await bookingModel.findById(id))!;
}
