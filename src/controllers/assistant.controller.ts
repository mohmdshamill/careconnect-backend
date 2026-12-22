import type { Request, Response } from "express";
import { reply } from "../services/assistant.service";

export async function chat(req: Request, res: Response) {
  res.json(await reply(req.body.messages));
}
