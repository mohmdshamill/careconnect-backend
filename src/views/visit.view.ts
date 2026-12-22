import type { VisitWithDetails } from "../models/homecare.model";

export const visitView = (v: VisitWithDetails) => ({
  id: v.id,
  code: v.code,
  status: v.status,
  service: v.service,
  date: v.date,
  time: v.time,
  address: v.address,
  city: v.city,
  latitude: v.latitude,
  longitude: v.longitude,
  notes: v.notes,
  history: v.history,
  createdAt: v.createdAt,
  patient: v.patient,
  provider: { id: v.provider.id, name: v.provider.name, phone: v.provider.phone, city: v.provider.city },
});
