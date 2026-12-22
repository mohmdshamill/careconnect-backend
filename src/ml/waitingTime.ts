import { prisma } from "../config/prisma";
import { RandomForestRegressor, mulberry32 } from "./randomForest";

export interface WaitFeatures {
  patientsAhead: number;
  tokenNumber: number;
  avgConsultMinutes: number;
  doctorDelayMinutes: number;
  hourOfDay: number;
}

const toRow = (f: WaitFeatures) => [
  f.patientsAhead,
  f.tokenNumber,
  f.avgConsultMinutes,
  f.doctorDelayMinutes,
  f.hourOfDay,
  f.patientsAhead * f.avgConsultMinutes,
];

/**
 * Simulated queues, used because no real hospital history exists yet. The assumed
 * pattern: wait grows with queue length x consultation time, plus doctor delay,
 * with slower evenings and random noise.
 */
function simulate(n: number) {
  const rand = mulberry32(7);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  return Array.from({ length: n }, () => {
    const patientsAhead = int(0, 40);
    const features: WaitFeatures = {
      patientsAhead,
      tokenNumber: patientsAhead + int(1, 8),
      avgConsultMinutes: int(4, 25),
      doctorDelayMinutes: rand() < 0.6 ? 0 : int(5, 45),
      hourOfDay: int(8, 20),
    };
    const pace = features.hourOfDay >= 17 ? 1.12 : 1;
    const noise = (rand() - 0.5) * 2 * (2 + patientsAhead * 0.6);
    const wait = Math.max(0, patientsAhead * features.avgConsultMinutes * pace + features.doctorDelayMinutes + noise);
    return { features, wait, real: false };
  });
}

export interface ModelInfo {
  algorithm: string;
  simulatedRows: number;
  realRows: number;
  testMae: number;
  testR2: number;
  trainedAt: string;
}

let model: RandomForestRegressor | null = null;
let info: ModelInfo | null = null;

export async function trainWaitingModel(): Promise<ModelInfo> {
  const records = await prisma.waitingTimeRecord.findMany({ orderBy: { createdAt: "desc" }, take: 2000 });
  const simulated = simulate(1500);
  const real = records.map((r) => ({ features: r as WaitFeatures, wait: r.actualWaitMinutes, real: true }));

  // Every fifth row is held out for evaluation. Real rows count three times in training.
  const all = [...simulated, ...real];
  const test = all.filter((_, i) => i % 5 === 0);
  const train = all.filter((_, i) => i % 5 !== 0).flatMap((r) => (r.real ? [r, r, r] : [r]));

  const forest = new RandomForestRegressor().fit(
    train.map((r) => toRow(r.features)),
    train.map((r) => r.wait),
  );

  const errors = test.map((r) => forest.predict(toRow(r.features)) - r.wait);
  const avg = test.reduce((s, r) => s + r.wait, 0) / test.length;
  const ssRes = errors.reduce((s, e) => s + e * e, 0);
  const ssTot = test.reduce((s, r) => s + (r.wait - avg) ** 2, 0);

  model = forest;
  info = {
    algorithm: "Random Forest Regression (40 trees)",
    simulatedRows: simulated.length,
    realRows: real.length,
    testMae: Math.round((errors.reduce((s, e) => s + Math.abs(e), 0) / errors.length) * 10) / 10,
    testR2: Math.round((1 - ssRes / ssTot) * 1000) / 1000,
    trainedAt: new Date().toISOString(),
  };
  return info;
}

export const modelInfo = () => info;

export function predictWaitMinutes(f: WaitFeatures) {
  if (f.patientsAhead === 0) return f.doctorDelayMinutes;
  const minutes = model ? model.predict(toRow(f)) : f.patientsAhead * f.avgConsultMinutes + f.doctorDelayMinutes;
  return Math.max(0, Math.round(minutes));
}
