import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as assistant from "../controllers/assistant.controller";
import * as homecare from "../controllers/homecare.controller";
import * as hospital from "../controllers/hospital.controller";
import * as pharmacy from "../controllers/pharmacy.controller";
import { validate } from "../middlewares/validate.middleware";
import { chatSchema } from "../validators/schemas";

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  message: { message: "You're sending messages quickly. Please wait a minute" },
});

const router = Router();
router.get("/hospitals", hospital.search);
router.get("/hospitals/specializations", hospital.specializations);
router.get("/hospitals/:id", hospital.show);
router.get("/doctors/:doctorId/availability", hospital.doctorAvailability);
router.get("/medicines/search", pharmacy.searchMedicine);
router.get("/medicines/suggest", pharmacy.suggest);
router.get("/pharmacies", pharmacy.nearby);
router.get("/pharmacies/:id", pharmacy.show);
router.get("/home-care/providers", homecare.providers);
router.post("/assistant/chat", chatLimiter, validate(chatSchema), assistant.chat);
export default router;
