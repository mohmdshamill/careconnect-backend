import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export const userModel = {
  findById: (id: string) => prisma.user.findUnique({ where: { id } }),
  findByEmail: (email: string) => prisma.user.findUnique({ where: { email } }),
  create: (data: Prisma.UserCreateInput) => prisma.user.create({ data }),
  update: (id: string, data: Prisma.UserUpdateInput) => prisma.user.update({ where: { id }, data }),
  list: (where: Prisma.UserWhereInput) => prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
};
