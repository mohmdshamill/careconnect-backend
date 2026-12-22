import { app } from "./app";
import { env } from "./config/env";
import { trainWaitingModel } from "./ml/waitingTime";

async function start() {
  try {
    const info = await trainWaitingModel();
    console.log(`Waiting-time model ready (test MAE ${info.testMae} min, ${info.realRows} real records)`);
  } catch (err) {
    console.error("Could not reach the database. Check DATABASE_URL and run the migrations.", err);
    process.exit(1);
  }
  app.listen(env.PORT, () => console.log(`CareConnect API on http://localhost:${env.PORT}`));
}

start();
