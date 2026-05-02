const express = require("express");
const { log } = require("../../logging_middleware/src/logger");

const app = express();
app.use(express.json());

const BASE_URL = process.env.EVAL_BASE_URL || "http://20.207.122.201/evaluation-service";

async function safeLog(level, pkg, message) {
  try {
    await log("backend", level, pkg, message);
  } catch (_) {
    // logging failures must not break business APIs
  }
}

async function fetchJson(path) {
  const response = await fetch(`${BASE_URL}${path}`);
  if (!response.ok) {
    throw new Error(`upstream ${path} failed with ${response.status}`);
  }
  return response.json();
}

function optimizeTasks(tasks, capacity) {
  const n = tasks.length;
  const dp = Array.from({ length: n + 1 }, () => Array(capacity + 1).fill(0));

  for (let i = 1; i <= n; i += 1) {
    const duration = tasks[i - 1].Duration;
    const impact = tasks[i - 1].Impact;
    for (let h = 0; h <= capacity; h += 1) {
      dp[i][h] = dp[i - 1][h];
      if (duration <= h) {
        const candidate = dp[i - 1][h - duration] + impact;
        if (candidate > dp[i][h]) dp[i][h] = candidate;
      }
    }
  }

  const chosen = [];
  let h = capacity;
  for (let i = n; i >= 1; i -= 1) {
    if (dp[i][h] !== dp[i - 1][h]) {
      chosen.push(tasks[i - 1]);
      h -= tasks[i - 1].Duration;
    }
  }

  return {
    maxImpact: dp[n][capacity],
    totalDuration: chosen.reduce((sum, task) => sum + task.Duration, 0),
    selectedTasks: chosen.reverse(),
  };
}

app.get("/health", async (_req, res) => {
  await safeLog("info", "route", "health check success");
  return res.json({ status: "ok" });
});

app.get("/schedule/:depotId", async (req, res) => {
  const start = Date.now();
  try {
    const depotId = Number(req.params.depotId);
    const [{ depots }, { vehicles }] = await Promise.all([fetchJson("/depots"), fetchJson("/vehicles")]);
    const depot = depots.find((d) => d.ID === depotId);
    if (!depot) {
      await safeLog("warn", "controller", `depot not found: ${depotId}`);
      return res.status(404).json({ message: "depot not found" });
    }

    const result = optimizeTasks(vehicles, depot.MechanicHours);
    const response = {
      depot: { id: depot.ID, mechanicHours: depot.MechanicHours },
      result,
      responseTimeMs: Date.now() - start,
    };

    await safeLog("info", "service", `schedule created for depot ${depotId}`);
    return res.json(response);
  } catch (error) {
    await safeLog("error", "handler", `schedule failure: ${error.message}`);
    return res.status(502).json({ message: "failed to generate schedule" });
  }
});

app.get("/schedule", async (_req, res) => {
  try {
    const { depots } = await fetchJson("/depots");
    const { vehicles } = await fetchJson("/vehicles");

    const schedules = depots.map((depot) => ({
      depot: { id: depot.ID, mechanicHours: depot.MechanicHours },
      result: optimizeTasks(vehicles, depot.MechanicHours),
    }));

    await safeLog("info", "service", `generated schedules for ${schedules.length} depots`);
    return res.json({ schedules });
  } catch (error) {
    await safeLog("error", "handler", `batch schedule failure: ${error.message}`);
    return res.status(502).json({ message: "failed to generate schedules" });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, async () => {
  await safeLog("info", "service", `vehicle scheduler started on ${port}`);
});
