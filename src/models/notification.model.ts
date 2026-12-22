import { prisma } from "../config/prisma";

export const notificationModel = {
  create: (userId: string, title: string, body: string, link?: string) =>
    prisma.notification.create({ data: { userId, title, body, link } }),
  list: (userId: string) => prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 30 }),
  markAllRead: (userId: string) =>
    prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } }),
};
