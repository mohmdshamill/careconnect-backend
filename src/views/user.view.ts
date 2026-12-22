import type { User } from "@prisma/client";

/** Views shape what leaves the API. The password hash never does. */
export const userView = ({ id, name, email, phone, role, isActive, createdAt }: User) => ({
  id,
  name,
  email,
  phone,
  role,
  isActive,
  createdAt,
});
