import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as auth from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { loginSchema, passwordSchema, profileSchema, registerSchema } from "../validators/schemas";

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { message: "Too many attempts. Please wait a few minutes" },
});

const router = Router();
router.post("/register", limiter, validate(registerSchema), auth.register);
router.post("/login", limiter, validate(loginSchema), auth.login);
router.get("/me", requireAuth, auth.me);
router.put("/me", requireAuth, validate(profileSchema), auth.updateMe);
router.put("/password", limiter, requireAuth, validate(passwordSchema), auth.changePassword);
export default router;
