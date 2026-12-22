import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { doctorModel } from "../models/doctor.model";
import { hospitalModel } from "../models/hospital.model";
import { userModel } from "../models/user.model";
import { availability } from "../services/booking.service";
import * as queue from "../services/queue.service";
import { toDateKey } from "../utils/date";
import { badRequest, conflict, notFound, param, query } from "../utils/http";

// Account ids never leave the public API.
const publicHospital = <T extends { ownerId: string; doctors: { userId: string | null }[] }>({ ownerId, doctors, ...hospital }: T) => ({
  ...hospital,
  doctors: doctors.map(({ userId, ...doctor }) => doctor),
});

/** A new, separate account for the doctor. An existing account is never taken over. */
async function newDoctorLogin(name: string, email?: string, phone?: string, password?: string) {
  if (!email || !phone || !password) throw badRequest("Enter the doctor's email, phone and password");
  if (await userModel.findByEmail(email)) throw conflict("An account with this email already exists");
  return { create: { name, email, phone, role: "DOCTOR" as const, passwordHash: await bcrypt.hash(password, 12) } };
}

// Public
export async function search(req: Request, res: Response) {
  const list = await hospitalModel.searchVerified(query(req, "q"), query(req, "city"), query(req, "specialization"));
  res.json(list.map(publicHospital));
}
export async function specializations(_req: Request, res: Response) {
  res.json((await hospitalModel.specializations()).map((s) => s.specialization));
}
export async function show(req: Request, res: Response) {
  const hospital = await hospitalModel.findVerified(param(req, "id"));
  if (!hospital) throw notFound("Hospital");
  res.json(publicHospital(hospital));
}
export async function doctorAvailability(req: Request, res: Response) {
  res.json(await availability(param(req, "doctorId"), query(req, "date") || toDateKey()));
}

// Hospital account
export async function mine(req: Request, res: Response) {
  res.json(await hospitalModel.findByOwner(req.user!.id));
}
export async function saveProfile(req: Request, res: Response) {
  res.json(await hospitalModel.upsertForOwner(req.user!.id, req.body));
}
export async function addDoctor(req: Request, res: Response) {
  const hospital = await hospitalModel.findByOwner(req.user!.id);
  if (!hospital) throw badRequest("Add your hospital details first");
  const { email, phone, password, ...data } = req.body;
  const user = await newDoctorLogin(data.name, email, phone, password);
  res.status(201).json(await doctorModel.create({ ...data, hospital: { connect: { id: hospital.id } }, user }));
}
async function ownedDoctor(req: Request) {
  const doctor = await doctorModel.findOwned(param(req, "id"), req.user!.id);
  if (!doctor) throw notFound("Doctor");
  return doctor;
}
export async function updateDoctor(req: Request, res: Response) {
  const doctor = await ownedDoctor(req);
  const { email, phone, password, ...data } = req.body;
  let user;
  if (doctor.userId) {
    const current = await userModel.findById(doctor.userId);
    if (email && email !== current!.email && (await userModel.findByEmail(email))) {
      throw conflict("An account with this email already exists");
    }
    user = {
      update: { name: data.name, email, phone, passwordHash: password ? await bcrypt.hash(password, 12) : undefined },
    };
  } else if (email || password) {
    user = await newDoctorLogin(data.name, email, phone, password);
  }
  res.json(await doctorModel.update(doctor.id, { ...data, user }));
}
export async function sessions(req: Request, res: Response) {
  res.json(await queue.listSessions(req.user!.id, query(req, "date") || toDateKey()));
}
export async function callNext(req: Request, res: Response) {
  const outcome = req.body?.outcome === "NO_SHOW" ? "NO_SHOW" : "COMPLETED";
  res.json(await queue.callNext(param(req, "id"), req.user!.id, outcome));
}
