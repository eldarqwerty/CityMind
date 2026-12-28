import express from "express";
import { resolve } from "node:path";
import { createApp } from "./backend/app.js";
const app = createApp();
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: {
      middlewareMode: true,
      fs: {
        deny: [
          ".env",
          ".env.*",
          "**/*.{pem,crt,db,db-*}",
          "**/.git/**",
          "**/backend/**",
          "**/api/**",
        ],
      },
    },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static("dist"));
  app.get(["/dashboard", "/map", "/council"], (_, res) =>
    res.sendFile(resolve("dist/index.html")),
  );
}
const port = Number(process.env.PORT || 3100);
app.listen(port, "127.0.0.1", () =>
  console.log("CityMind http://127.0.0.1:" + port),
);
