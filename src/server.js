import { loadConfig } from "./config.js";
import { createApp } from "./app.js";

const config = loadConfig();
const { app } = createApp(config);

const server = app.listen(config.port, () => {
  console.log(`weather-currency-api listening on http://localhost:${config.port}`);
});

// Docker sends SIGTERM on `docker stop`: finish the requests in progress, then exit
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down`);
    server.close(() => process.exit(0));
  });
}
