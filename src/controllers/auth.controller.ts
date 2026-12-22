import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { signToken } from "../middlewares/auth.middleware";
import { userModel } from "../models/user.model";
import { HttpError, badRequest, conflict } from "../utils/http";
import { userView } from "../views/user.view";

export async function register(req: Request, res: Response) {
  const { password, ...data } = req.body;
  if (await userModel.findByEmail(data.email)) throw conflict("An account with this email already exists");
  const user = await userModel.create({ ...data, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ token: signToken(user.id), user: userView(user) });
}

export async function login(req: Request, res: Response) {
  const user = await userModel.findByEmail(req.body.email);
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect");
  }
  if (!user.isActive) throw new HttpError(403, "This account has been deactivated");
  res.json({ token: signToken(user.id), user: userView(user) });
}

export async function me(req: Request, res: Response) {
  res.json(userView((await userModel.findById(req.user!.id))!));
}

export async function updateMe(req: Request, res: Response) {
  res.json(userView(await userModel.update(req.user!.id, req.body)));
}

export async function changePassword(req: Request, res: Response) {
  const user = (await userModel.findById(req.user!.id))!;
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
    throw badRequest("Current password is incorrect");
  }
  await userModel.update(user.id, { passwordHash: await bcrypt.hash(req.body.newPassword, 12) });
  res.status(204).end();
}
