const express = require("express");
const { randomUUID } = require("crypto");

const app = express();
app.use(express.json());

const vehicles = new Map();

function computeDueTasks(vehicle, nowDate, odometer) {
  const due = [];
  for (const t of vehicle.tasks) {
    const dueByDate = t.intervalDays
      ? new Date(t.lastServiceDate).getTime() + t.intervalDays * 86400000 <= nowDate.getTime()
      : false;
    const dueByOdo = t.intervalKm ? t.lastServiceKm + t.intervalKm <= odometer : false;

    if (dueByDate || dueByOdo) {
      due.push({
        taskId: t.taskId,
        title: t.title,
        dueByDate,
        dueByOdometer: dueByOdo,
      });
    }
  }
  return due;
}

app.post("/vehicles", (req, res) => {
  const { plateNumber, model, currentOdometerKm = 0 } = req.body;
  if (!plateNumber || !model) return res.status(400).json({ message: "plateNumber and model are required" });

  const id = randomUUID();
  const vehicle = { id, plateNumber, model, currentOdometerKm, tasks: [] };
  vehicles.set(id, vehicle);
  return res.status(201).json(vehicle);
});

app.post("/vehicles/:id/tasks", (req, res) => {
  const vehicle = vehicles.get(req.params.id);
  if (!vehicle) return res.status(404).json({ message: "vehicle not found" });

  const { title, intervalDays = null, intervalKm = null, lastServiceDate, lastServiceKm = 0 } = req.body;
  if (!title || (!intervalDays && !intervalKm) || !lastServiceDate) {
    return res.status(400).json({ message: "title, lastServiceDate and one interval are required" });
  }

  const task = {
    taskId: randomUUID(),
    title,
    intervalDays,
    intervalKm,
    lastServiceDate,
    lastServiceKm,
  };
  vehicle.tasks.push(task);
  return res.status(201).json(task);
});

app.get("/vehicles/:id/due", (req, res) => {
  const vehicle = vehicles.get(req.params.id);
  if (!vehicle) return res.status(404).json({ message: "vehicle not found" });

  const now = req.query.date ? new Date(req.query.date) : new Date();
  const odometer = Number(req.query.odometer || vehicle.currentOdometerKm || 0);

  return res.json({ vehicleId: vehicle.id, due: computeDueTasks(vehicle, now, odometer) });
});

app.post("/scheduler/daily", (req, res) => {
  const date = req.body.date ? new Date(req.body.date) : new Date();
  const reminders = [];

  for (const vehicle of vehicles.values()) {
    const due = computeDueTasks(vehicle, date, vehicle.currentOdometerKm);
    if (due.length) reminders.push({ vehicleId: vehicle.id, plateNumber: vehicle.plateNumber, due });
  }

  return res.json({ date: date.toISOString().slice(0, 10), reminders });
});

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`vehicle maintenance scheduler running on ${port}`);
});
