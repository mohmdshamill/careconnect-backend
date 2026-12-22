import { Router } from "express";
import * as doctor from "../controllers/doctor.controller";
import * as homecare from "../controllers/homecare.controller";
import * as hospital from "../controllers/hospital.controller";
import * as pharmacy from "../controllers/pharmacy.controller";
import { requireAuth, requireRole } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import * as s from "../validators/schemas";

const hospitalRouter = Router();
hospitalRouter.use(requireAuth, requireRole("HOSPITAL"));
hospitalRouter.get("/", hospital.mine);
hospitalRouter.put("/", validate(s.hospitalSchema), hospital.saveProfile);
hospitalRouter.post("/doctors", validate(s.doctorSchema), hospital.addDoctor);
hospitalRouter.put("/doctors/:id", validate(s.doctorSchema), hospital.updateDoctor);
hospitalRouter.get("/sessions", hospital.sessions);
hospitalRouter.post("/sessions/:id/next", hospital.callNext);

const pharmacyRouter = Router();
pharmacyRouter.use(requireAuth, requireRole("PHARMACY"));
pharmacyRouter.get("/", pharmacy.mine);
pharmacyRouter.put("/", validate(s.pharmacySchema), pharmacy.saveProfile);
pharmacyRouter.post("/stock", validate(s.stockSchema), pharmacy.saveStock);
pharmacyRouter.delete("/stock/:id", pharmacy.removeStock);

const providerRouter = Router();
providerRouter.use(requireAuth, requireRole("PROVIDER"));
providerRouter.get("/", homecare.myProfile);
providerRouter.put("/", validate(s.providerSchema), homecare.saveProfile);
providerRouter.get("/visits", homecare.assigned);
providerRouter.post("/visits/:id/status", validate(s.visitStatusSchema), homecare.updateStatus);

const doctorRouter = Router();
doctorRouter.use(requireAuth, requireRole("DOCTOR"));
doctorRouter.get("/", doctor.me);
doctorRouter.get("/sessions", doctor.sessions);
doctorRouter.post("/schedules", validate(s.scheduleSchema), doctor.addSchedule);
doctorRouter.delete("/schedules/:id", doctor.removeSchedule);
doctorRouter.post("/bookings/:id/mark", validate(s.markSchema), doctor.mark);

const router = Router();
router.use("/doctor", doctorRouter);
router.use("/hospital", hospitalRouter);
router.use("/pharmacy", pharmacyRouter);
router.use("/provider", providerRouter);
export default router;
