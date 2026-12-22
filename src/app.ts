import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import adminRoutes from "./routes/admin.routes";
import authRoutes from "./routes/auth.routes";
import partnerRoutes from "./routes/partner.routes";
import patientRoutes from "./routes/patient.routes";
import publicRoutes from "./routes/public.routes";

export const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGINS.split(",").map((o) => o.trim()) }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => void res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", publicRoutes);
app.use("/api", partnerRoutes);
app.use("/api", patientRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
