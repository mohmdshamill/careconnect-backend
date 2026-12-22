import { randomBytes } from "crypto";

export const makeCode = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;
