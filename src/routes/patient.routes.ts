import { Router } from "express";
import * as booking from "../controllers/booking.controller";
import * as homecare from "../controllers/homecare.controller";
import * as notification from "../controllers/notification.controller";
import { requireAuth, requireRole } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { bookingSchema, homeVisitSchema, paySchema } from "../validators/schemas";

const router = Router();
const patient = [requireAuth, requireRole("PATIENT")];

router.get("/notifications", requireAuth, notification.list);
router.post("/notifications/read", requireAuth, notification.readAll);

router.get("/bookings/mine", ...patient, booking.listMine);
router.post("/bookings", ...patient, validate(bookingSchema), booking.create);
router.get("/bookings/:id", requireAuth, booking.show);
router.post("/bookings/:id/pay", ...patient, validate(paySchema), booking.pay);
router.post("/bookings/:id/cancel", ...patient, booking.cancel);

router.get("/home-visits/mine", ...patient, homecare.listMine);
router.post("/home-visits", ...patient, validate(homeVisitSchema), homecare.request);
router.post("/home-visits/:id/cancel", ...patient, homecare.cancel);
export default router;
