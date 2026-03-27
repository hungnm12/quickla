const http = require("http");
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { URL } = require("url");

loadEnv(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const SCHEMA_PATH = path.join(__dirname, "schema.sql");
const MACHINES = ["HT-1", "HT-2", "HT-3"];

const DB_CONFIG = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "sampling_for_learning",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

let pool;

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": MIME_TYPES[".json"] });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, { "Content-Type": contentType });
  res.end(text);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function validateReading(payload) {
  const required = ["machine", "timestamp", "settingA", "settingB", "actualA", "actualB"];
  for (const key of required) {
    if (payload[key] === undefined || payload[key] === null || payload[key] === "") {
      return `${key} is required`;
    }
  }

  if (!MACHINES.includes(payload.machine)) {
    return "machine must be HT-1, HT-2, or HT-3";
  }

  if (Number.isNaN(Date.parse(payload.timestamp))) {
    return "timestamp is invalid";
  }

  return null;
}

function toCsv(records) {
  const header = ["Machine", "Timestamp", "Setting A", "Setting B", "Actual A", "Actual B", "Status"];
  const rows = records.map((item) => [
    item.machine,
    item.timestamp,
    item.settingA,
    item.settingB,
    item.actualA,
    item.actualB,
    item.status,
  ]);
  return [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

function buildFilters(searchParams) {
  const filters = [];
  const values = [];

  const machine = searchParams.get("machine");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (machine) {
    filters.push("machine = ?");
    values.push(machine);
  }
  if (from) {
    filters.push("recorded_at >= ?");
    values.push(new Date(from));
  }
  if (to) {
    filters.push("recorded_at <= ?");
    values.push(new Date(to));
  }

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  return { whereClause, values };
}

function mapMeasurement(row) {
  return {
    id: row.id,
    machine: row.machine,
    timestamp: new Date(row.recorded_at).toISOString(),
    settingA: Number(row.setting_a),
    settingB: Number(row.setting_b),
    actualA: Number(row.actual_a),
    actualB: Number(row.actual_b),
    status: row.status,
  };
}

async function queryMeasurements(searchParams) {
  const { whereClause, values } = buildFilters(searchParams);
  const [rows] = await pool.query(
    `SELECT id, machine, recorded_at, setting_a, setting_b, actual_a, actual_b, status
     FROM measurements
     ${whereClause}
     ORDER BY recorded_at ASC`,
    values
  );
  return rows.map(mapMeasurement);
}

async function createMeasurement(payload) {
  const normalized = {
    machine: payload.machine,
    recordedAt: new Date(payload.timestamp),
    settingA: Number(payload.settingA),
    settingB: Number(payload.settingB),
    actualA: Number(payload.actualA),
    actualB: Number(payload.actualB),
  };
  const baseline = (normalized.settingA + normalized.settingB) / 2;
  const status = normalized.actualA > baseline + 10 || normalized.actualB > baseline + 10 ? "warning" : "stable";

  const [result] = await pool.query(
    `INSERT INTO measurements (machine, recorded_at, setting_a, setting_b, actual_a, actual_b, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      normalized.machine,
      normalized.recordedAt,
      normalized.settingA,
      normalized.settingB,
      normalized.actualA,
      normalized.actualB,
      status,
    ]
  );

  return {
    id: result.insertId,
    machine: normalized.machine,
    timestamp: normalized.recordedAt.toISOString(),
    settingA: normalized.settingA,
    settingB: normalized.settingB,
    actualA: normalized.actualA,
    actualB: normalized.actualB,
    status,
  };
}

async function getSummary() {
  const [countRows] = await pool.query("SELECT COUNT(*) AS totalRecords FROM measurements");
  const totalRecords = Number(countRows[0].totalRecords || 0);

  const latestRows = await Promise.all(
    MACHINES.map(async (machine) => {
      const [rows] = await pool.query(
        `SELECT id, machine, recorded_at, setting_a, setting_b, actual_a, actual_b, status
         FROM measurements
         WHERE machine = ?
         ORDER BY recorded_at DESC
         LIMIT 1`,
        [machine]
      );
      return rows[0] ? mapMeasurement(rows[0]) : null;
    })
  );

  const validMachines = latestRows.filter(Boolean);
  const averageSetup = validMachines.length
    ? validMachines.reduce((sum, item) => sum + (item.settingA + item.settingB) / 2, 0) / validMachines.length
    : 0;

  return {
    machines: latestRows,
    totalRecords,
    averageSetup,
  };
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendText(res, 404, "Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(data);
  });
}

async function ensureDatabase() {
  const adminConnection = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    multipleStatements: true,
  });

  await adminConnection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\``);
  await adminConnection.end();

  pool = mysql.createPool({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    database: DB_CONFIG.database,
    waitForConnections: true,
    connectionLimit: 10,
  });

  const schema = fs.readFileSync(SCHEMA_PATH, "utf8");
  await pool.query(schema);

  const [rows] = await pool.query("SELECT COUNT(*) AS total FROM measurements");
  if (Number(rows[0].total || 0) > 0) {
    return;
  }

  const seedRows = [];
  const now = Date.now();
  for (let step = 0; step < 18; step += 1) {
    const recordedAt = new Date(now - (17 - step) * 5 * 60 * 1000);
    MACHINES.forEach((machine, index) => {
      const base = [250, 350, 250][index];
      const offset = Math.round(Math.sin((step + index) / 2) * 12 + (index === 2 ? -4 : 6));
      const actualA = base + offset;
      const actualB = base + Math.round(Math.cos((step + index) / 2) * 10);
      const status = actualA > base + 8 || actualB > base + 8 ? "warning" : "stable";
      seedRows.push([machine, recordedAt, base, base, actualA, actualB, status]);
    });
  }

  await pool.query(
    `INSERT INTO measurements (machine, recorded_at, setting_a, setting_b, actual_a, actual_b, status)
     VALUES ?`,
    [seedRows]
  );
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const { pathname, searchParams } = requestUrl;

  try {
    if (pathname === "/api/measurements" && req.method === "GET") {
      const filtered = await queryMeasurements(searchParams);
      sendJson(res, 200, filtered);
      return;
    }

    if (pathname === "/api/measurements" && req.method === "POST") {
      const payload = await parseBody(req);
      const error = validateReading(payload);
      if (error) {
        sendJson(res, 400, { error });
        return;
      }

      const created = await createMeasurement(payload);
      sendJson(res, 201, created);
      return;
    }

    if (pathname === "/api/summary" && req.method === "GET") {
      const response = await getSummary();
      sendJson(res, 200, response);
      return;
    }

    if (pathname === "/api/export" && req.method === "GET") {
      const filtered = await queryMeasurements(searchParams);
      const csv = toCsv(filtered);
      const stamp = new Date().toISOString().slice(0, 10);
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="temperature-export-${stamp}.csv"`,
      });
      res.end(csv);
      return;
    }

    serveStatic(req, res, pathname);
  } catch (error) {
    const statusCode = error.code === "ER_ACCESS_DENIED_ERROR" ? 500 : 500;
    sendJson(res, statusCode, { error: error.message || "Server error" });
  }
});

async function start() {
  await ensureDatabase();
  server.listen(PORT, () => {
    console.log(`Temperature dashboard running at http://localhost:${PORT}`);
    console.log(`Connected to MySQL database ${DB_CONFIG.database} on ${DB_CONFIG.host}:${DB_CONFIG.port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error.message);
  process.exit(1);
});
