import { prisma } from "../config/prisma";
import { notificationModel } from "../models/notification.model";
import { atTime, toDateKey } from "../utils/date";
import { badRequest, notFound } from "../utils/http";

export const listSessions = (ownerId: string, date: string) =>
  prisma.tokenSession.findMany({
    where: { date, doctor: { hospital: { ownerId } } },
    include: {
      doctor: { select: { id: true, name: true, specialization: true, delayMinutes: true } },
      bookings: {
        where: { status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] } },
        select: { id: true, code: true, tokenNumber: true, patientName: true, status: true },
        orderBy: { tokenNumber: "asc" },
      },
    },
    orderBy: { startTime: "asc" },
  });

/** Closes the current consultation and calls the next confirmed token. */
export async function callNext(sessionId: string, ownerId: string, outcome: "COMPLETED" | "NO_SHOW") {
  const session = await prisma.tokenSession.findFirst({
    where: { id: sessionId, doctor: { hospital: { ownerId } } },
    include: { doctor: true, bookings: { orderBy: { tokenNumber: "asc" } } },
  });
  if (!session) throw notFound("Session");
  if (session.date !== toDateKey()) throw badRequest("You can only run today's queue");

  await prisma.booking.updateMany({ where: { sessionId, status: "IN_CONSULTATION" }, data: { status: outcome } });

  const waiting = session.bookings.filter((b) => b.status === "CONFIRMED");
  const next = waiting[0];
  if (!next) return { calledToken: null };

  const now = new Date();
  await prisma.$transaction([
    prisma.booking.update({ where: { id: next.id }, data: { status: "IN_CONSULTATION", calledAt: now } }),
    prisma.tokenSession.update({
      where: { id: sessionId },
      data: { currentToken: Math.max(session.currentToken, next.tokenNumber) },
    }),
  ]);

  // Record how long this token actually took to be called, as training data.
  const start = atTime(session.date, session.startTime);
  const waited = Math.round((now.getTime() - start.getTime()) / 60000);
  if (waited >= 0 && waited <= 480) {
    await prisma.waitingTimeRecord.create({
      data: {
        doctorId: session.doctorId,
        patientsAhead: session.bookings.filter(
          (b) => b.tokenNumber < next.tokenNumber && !["CANCELLED", "PENDING_PAYMENT", "NO_SHOW"].includes(b.status),
        ).length,
        tokenNumber: next.tokenNumber,
        avgConsultMinutes: session.doctor.avgConsultMinutes,
        doctorDelayMinutes: session.doctor.delayMinutes,
        hourOfDay: start.getHours(),
        actualWaitMinutes: waited,
      },
    });
  }

  await notificationModel.create(
    next.patientId,
    "It's your turn",
    `Token ${next.tokenNumber} is being called for ${session.doctor.name}.`,
    `/bookings/${next.id}`,
  );
  const soon = waiting[2];
  if (soon) {
    await notificationModel.create(
      soon.patientId,
      "Your turn is coming up",
      `There is one patient waiting ahead of token ${soon.tokenNumber}.`,
      `/bookings/${soon.id}`,
    );
  }
  return { calledToken: next.tokenNumber };
}
