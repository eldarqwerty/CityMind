import { createApp } from "../../backend/app.js";

// The first version of the API (/api/session, /api/state, …) keeps serving classic cities.
export const config = { api: { bodyParser: false, externalResolver: true } };
let app;
export default function handler(req, res) {
  app ??= createApp();
  return new Promise((resolve) => { res.on("close", resolve); app(req, res); });
}
