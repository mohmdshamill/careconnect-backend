import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { env } from "../config/env";
import { userModel } from "../models/user.model";
import { HttpError, forbidden } from "../utils/http";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; name: string };
    }
  }
}

export const signToken = (userId: string) => jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: "7d" });

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!token) throw new HttpError(401, "Please log in to continue");

  let userId: string;
  try {
    userId = String((jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload).sub);
  } catch {
    throw new HttpError(401, "Your session has expired. Please log in again");
  }

  // Read the user each time so a deactivated account loses access immediately.
  const user = await userModel.findById(userId);
  if (!user || !user.isActive) throw new HttpError(401, "This account is not active");
  req.user = { id: user.id, role: user.role, name: user.name };
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) throw forbidden();
    next();
  };
