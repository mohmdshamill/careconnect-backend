import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { HttpError } from "../utils/http";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ message: `No route for ${req.method} ${req.path}` });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return void res.status(err.status).json({ message: err.message });
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return void res.status(400).json({ message: `${issue.path.join(".") || "input"}: ${issue.message}` });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return void res.status(409).json({ message: "That record already exists" });
    if (err.code === "P2025") return void res.status(404).json({ message: "Record not found" });
  }
  const status = (err as { status?: number }).status;
  if (status && status < 500) return void res.status(status).json({ message: "Invalid request" });
  console.error(err);
  res.status(500).json({ message: "Something went wrong on our side. Please try again" });
}
