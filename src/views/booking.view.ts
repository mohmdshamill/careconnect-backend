import type { BookingWithDetails } from "../models/booking.model";

export const bookingView = (b: BookingWithDetails) => {
  const { doctor, ...session } = b.session;
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    tokenNumber: b.tokenNumber,
    patientName: b.patientName,
    createdAt: b.createdAt,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    currentToken: session.currentToken,
    fee: doctor.fee,
    doctor: { id: doctor.id, name: doctor.name, specialization: doctor.specialization },
    hospital: {
      id: doctor.hospital.id,
      name: doctor.hospital.name,
      address: doctor.hospital.address,
      city: doctor.hospital.city,
      phone: doctor.hospital.phone,
    },
    payment: b.payment && {
      amount: b.payment.amount,
      method: b.payment.method,
      reference: b.payment.reference,
      status: b.payment.status,
      paidAt: b.payment.paidAt,
      refundedAt: b.payment.refundedAt,
    },
  };
};
