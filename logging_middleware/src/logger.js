const ALLOWED = {
  stack: new Set(["backend", "frontend"]),
  level: new Set(["debug", "info", "warn", "error", "fatal"]),
  backendPackage: new Set([
    "cache",
    "controller",
    "cron_job",
    "db",
    "domain",
    "handler",
    "repository",
    "route",
    "service",
  ]),
  frontendPackage: new Set(["api", "component", "hook", "page", "state", "style"]),
  commonPackage: new Set(["auth", "config", "middleware", "utils"]),
};

function assertLowerCase(field, value) {
  if (value !== value.toLowerCase()) {
    throw new Error(`${field} must be lowercase`);
  }
}

function validate(stack, level, pkg, message) {
  assertLowerCase("stack", stack);
  assertLowerCase("level", level);
  assertLowerCase("package", pkg);

  if (!ALLOWED.stack.has(stack)) throw new Error("invalid stack");
  if (!ALLOWED.level.has(level)) throw new Error("invalid level");

  const pkgAllowed =
    ALLOWED.commonPackage.has(pkg) ||
    (stack === "backend" && ALLOWED.backendPackage.has(pkg)) ||
    (stack === "frontend" && ALLOWED.frontendPackage.has(pkg));

  if (!pkgAllowed) throw new Error("invalid package");
  if (!message || typeof message !== "string") throw new Error("message is required");
}

async function log(stack, level, pkg, message, options = {}) {
  validate(stack, level, pkg, message);

  const endpoint = options.endpoint || process.env.LOG_API_URL || "http://20.207.122.201/evaluation-service/logs";
  const token = options.token || process.env.LOG_ACCESS_TOKEN;
  if (!token) throw new Error("missing log access token");

  const payload = { stack, level, package: pkg, message };

  const start = Date.now();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const elapsedMs = Date.now() - start;
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = body.message || response.statusText;
    throw new Error(`log API failed (${response.status}): ${detail}`);
  }

  return {
    request: payload,
    response: body,
    responseTimeMs: elapsedMs,
  };
}

module.exports = { log };
