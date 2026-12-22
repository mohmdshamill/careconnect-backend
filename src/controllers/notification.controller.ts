import type { Request, Response } from "express";
import { notificationModel } from "../models/notification.model";

export async function list(req: Request, res: Response) {
  res.json(await notificationModel.list(req.user!.id));
}
export async function readAll(req: Request, res: Response) {
  await notificationModel.markAllRead(req.user!.id);
  res.status(204).end();
}
