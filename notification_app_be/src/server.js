const express = require("express");
const { log } = require("../../logging_middleware/src/logger");

const app = express();
app.use(express.json());

const BASE_URL = process.env.EVAL_BASE_URL || "http://20.207.122.201/evaluation-service";

async function safeLog(level, pkg, message) {
  try {
    await log("backend", level, pkg, message);
  } catch (_) {
    // noop
  }
}

function priorityWeight(type) {
  if (type === "Placement") return 3;
  if (type === "Result") return 2;
  return 1;
}

function parseTs(ts) {
  return new Date(ts.replace(" ", "T") + "Z").getTime();
}

app.get("/design/stage2", async (_req, res) => {
  const schema = {
    dbChoice: "sql-postgresql",
    tables: {
      notifications: ["id PK", "student_id", "type", "message", "priority", "created_at", "is_read"],
      notification_delivery: ["id PK", "notification_id FK", "channel", "status", "attempt", "last_error", "updated_at"],
      student_topic_subscriptions: ["student_id", "topic", "enabled", "updated_at"],
    },
    tradeoffs: {
      sqlPros: ["strong consistency", "rich indexing", "relational joins for analytics"],
      sqlCons: ["sharding complexity at very high write scale"],
      scaling: ["time-based partitioning", "read replicas", "async event fanout"],
    },
  };
  await safeLog("info", "controller", "served stage2 db design");
  res.json(schema);
});

app.get("/design/stage3", async (_req, res) => {
  res.json({
    efficient: false,
    whySlow: [
      "select * causes extra I/O",
      "missing composite index triggers scans",
      "order by createdAt can cause sort overhead",
    ],
    improvedQuery:
      "SELECT id, type, message, createdAt FROM notifications WHERE studentID = $1 AND isRead = false ORDER BY createdAt DESC LIMIT $2",
    indexes: [
      "CREATE INDEX idx_notifications_student_unread_created ON notifications(studentID, isRead, createdAt DESC)",
      "CREATE INDEX idx_notifications_type_created ON notifications(type, createdAt DESC)",
    ],
    indexAllColumns: "no - adds write overhead and storage bloat",
    placementLast7DaysQuery:
      "SELECT DISTINCT studentID FROM notifications WHERE type = 'Placement' AND createdAt >= NOW() - INTERVAL '7 days'",
  });
  await safeLog("info", "controller", "served stage3 query optimization");
});

app.get("/design/stage4", async (_req, res) => {
  res.json({
    improvements: [
      "cache unread notifications per user in redis with short TTL",
      "conditional GET with ETag and If-None-Match",
      "incremental sync via since timestamp",
      "push updates via SSE/WebSocket instead of full reload polling",
    ],
    tradeoffs: [
      "cache staleness risk",
      "more infra complexity",
      "WebSocket connection management overhead",
    ],
  });
  await safeLog("info", "service", "served stage4 performance remediation");
});

app.get("/design/stage5", async (_req, res) => {
  res.json({
    issues: [
      "synchronous serial processing blocks throughput",
      "provider rate limits and transient failures unhandled",
      "no retry, DLQ, or idempotency",
    ],
    redesign: [
      "persist notification intent first",
      "enqueue fanout jobs per channel",
      "workers send email/push asynchronously with retry/backoff",
      "DLQ for exhausted attempts",
    ],
    dbEmailTogether: "no - use outbox/event-driven eventual consistency",
  });
  await safeLog("info", "service", "served stage5 bulk redesign");
});

app.get("/priority-inbox", async (req, res) => {
  const topN = Math.max(1, Number(req.query.n || 5));
  try {
    const response = await fetch(`${BASE_URL}/notifications`);
    if (!response.ok) throw new Error(`upstream failed ${response.status}`);
    const body = await response.json();

    const ranked = body.notifications
      .slice()
      .sort((a, b) => {
        const p = priorityWeight(b.Type) - priorityWeight(a.Type);
        if (p !== 0) return p;
        return parseTs(b.Timestamp) - parseTs(a.Timestamp);
      })
      .slice(0, topN)
      .map((n, index) => ({
        rank: index + 1,
        id: n.ID,
        type: n.Type,
        message: n.Message,
        timestamp: n.Timestamp,
      }));

    await safeLog("info", "service", `generated priority inbox top ${topN}`);
    return res.json({ topN, notifications: ranked });
  } catch (error) {
    await safeLog("error", "handler", `priority inbox failure: ${error.message}`);
    return res.status(502).json({ message: "unable to fetch priority inbox" });
  }
});

const port = process.env.PORT || 8081;
app.listen(port, async () => {
  await safeLog("info", "service", `notification service started on ${port}`);
});
