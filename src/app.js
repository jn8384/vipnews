const express = require("express");
const cors = require("cors");
const { requestId } = require("./middlewares/request-id");
const { miniappAuth } = require("./middlewares/auth");
const authRoutes = require("./routes/auth-routes");
const newsRoutes = require("./routes/news-routes");
const pushRoutes = require("./routes/push-routes");
const userRoutes = require("./routes/user-routes");

const app = express();

app.use(cors());
app.use(express.json());
app.use(requestId);

app.get("/health", (_req, res) => {
  res.json({ code: 0, message: "ok" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1", miniappAuth);
app.use("/api/v1/news", newsRoutes);
app.use("/api/v1/push", pushRoutes);
app.use("/api/v1/user", userRoutes);

app.use((err, req, res, _next) => {
  res.status(500).json({
    code: 500,
    message: err.message || "internal server error",
    requestId: req.requestId,
  });
});

module.exports = app;
