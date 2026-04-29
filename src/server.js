const app = require("./app");
const { port } = require("./config");
const { startDailyDigestJob } = require("./jobs/daily-job");
const { ping } = require("./db/mysql");

app.listen(port, () => {
  console.log(`[vipnews] server started at http://localhost:${port}`);
});

startDailyDigestJob();

ping()
  .then(() => {
    console.log("[vipnews] mysql connected");
  })
  .catch((err) => {
    console.error("[vipnews] mysql connect failed", err.message);
  });
