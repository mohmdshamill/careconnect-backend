/** Creates the administrator account. Nothing else is seeded. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || "CareConnect Admin";

  if (!email || !password || password === "choose-a-strong-password" || password.length < 8) {
    throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD (8+ characters) in backend/.env, then seed again");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "ADMIN") {
    throw new Error(`${email} already belongs to a non-admin account. Use a different ADMIN_EMAIL.`);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash, role: "ADMIN" },
    update: { name, passwordHash, isActive: true },
  });
  console.log(`Admin ${existing ? "updated" : "created"}: ${email}`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
