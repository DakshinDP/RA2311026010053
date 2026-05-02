const express = require("express");
const { randomUUID } = require("crypto");

const app = express();
app.use(express.json());

const notifications = new Map();

app.post("/notifications", (req, res) => {
  const { userId, channels = [], title, message } = req.body;
  if (!userId || !channels.length || !title || !message) {
    return res.status(400).json({ message: "userId, channels, title and message are required" });
  }

  const id = randomUUID();
  const job = {
    id,
    userId,
    channels,
    title,
    message,
    status: "queued",
    attempts: 0,
    channelStatus: channels.map((ch) => ({ channel: ch, status: "queued" })),
    createdAt: new Date().toISOString(),
  };

  notifications.set(id, job);
  return res.status(201).json(job);
});

app.get("/notifications/:id", (req, res) => {
  const job = notifications.get(req.params.id);
  if (!job) return res.status(404).json({ message: "notification not found" });
  return res.json(job);
});

app.post("/notifications/:id/dispatch", (req, res) => {
  const job = notifications.get(req.params.id);
  if (!job) return res.status(404).json({ message: "notification not found" });

  job.attempts += 1;
  job.channelStatus = job.channelStatus.map((item) => ({ ...item, status: "sent" }));
  job.status = "sent";
  notifications.set(job.id, job);

  return res.json({ message: "dispatched", job });
});

const port = process.env.PORT || 8081;
app.listen(port, () => {
  console.log(`notification backend running on ${port}`);
});
