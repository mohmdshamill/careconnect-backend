import type { Request } from "express";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const badRequest = (m: string) => new HttpError(400, m);
export const forbidden = (m = "You do not have access to this") => new HttpError(403, m);
export const notFound = (what = "Record") => new HttpError(404, `${what} not found`);
export const conflict = (m: string) => new HttpError(409, m);

/** Route params are strings here; Express types allow arrays for wildcard routes. */
export const param = (req: Request, name: string) => String(req.params[name]);
export const query = (req: Request, name: string) => {
  const v = req.query[name];
  return typeof v === "string" ? v.trim() : "";
};
