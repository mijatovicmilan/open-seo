#!/usr/bin/env node
// Fork addition (FORK-CHANGES.md): start or update the local Docker OpenSEO
// (root compose.yaml) from the code in this checkout, in one command:
//
//   pnpm docker:up
//
// 1. Backs up the data volume to .backups/ (when the container exists,
//    starting it first if it is stopped).
// 2. Applies the migrations to a copy of that database first and stops if any
//    table loses rows.
// 3. Builds open-seo:local and recreates the container; its entrypoint applies
//    the migrations to the real database on start.
// 4. Waits until the container is healthy and published on 127.0.0.1:$PORT.
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CONTAINER = "open-seo-open-seo-1";
const DATA_DIR = "/app/.wrangler";
const D1_DIR = `${DATA_DIR}/state/v3/d1`;
const HEALTH_TIMEOUT_MS = 6 * 60_000;

const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { stdio: "inherit", ...options });
const read = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const step = (text) => console.log(`\n▸ ${text}`);
const fail = (text) => {
  console.error(`\n✗ ${text}`);
  process.exit(1);
};

function portFromEnv() {
  const line = existsSync(".env")
    ? read("grep", ["-E", "^PORT=", ".env"]).split("\n")[0]
    : "";
  return line ? line.slice("PORT=".length).trim() : "3001";
}

function containerExists() {
  return (
    spawnSync("docker", ["inspect", CONTAINER], { stdio: "ignore" }).status ===
    0
  );
}

function rowCounts(db) {
  const tables = read("sqlite3", [
    db,
    "select name from sqlite_master where type='table' and name not like 'sqlite_%' and name not like '_cf_%' and name != 'd1_migrations' order by name",
  ])
    .split("\n")
    .filter(Boolean);
  return new Map(
    tables.map((t) => [
      t,
      Number(read("sqlite3", [db, `select count(*) from "${t}"`])),
    ]),
  );
}

function checkMigrationsOnCopy() {
  const copy = mkdtempSync(join(tmpdir(), "openseo-docker-db-"));
  try {
    mkdirSync(join(copy, "v3"), { recursive: true });
    run("docker", [
      "cp",
      "-q",
      `${CONTAINER}:${D1_DIR}`,
      join(copy, "v3", "d1"),
    ]);
    const dir = join(copy, "v3", "d1", "miniflare-D1DatabaseObject");
    const file = readdirSync(dir).find(
      (f) => f.endsWith(".sqlite") && f !== "metadata.sqlite",
    );
    if (!file) fail("No D1 database found in the container.");
    const db = join(dir, file);
    const before = rowCounts(db);
    run(
      "pnpm",
      [
        "exec",
        "wrangler",
        "d1",
        "migrations",
        "apply",
        "DB",
        "--local",
        "--persist-to",
        copy,
      ],
      {
        env: { ...process.env, CI: "1" },
      },
    );
    const after = rowCounts(db);
    const lost = [...before].filter(([t, n]) => (after.get(t) ?? 0) < n);
    if (lost.length) {
      fail(
        `Migrations drop rows on a copy of the Docker database (${lost.map(([t, n]) => `${t}: ${n} → ${after.get(t) ?? 0}`).join(", ")}). Nothing was changed.`,
      );
    }
    console.log(
      "  Migrations apply cleanly on a copy; row counts unchanged or higher.",
    );
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

function portHolder(port) {
  const out = spawnSync(
    "lsof",
    ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fc"],
    { encoding: "utf8" },
  ).stdout;
  return out
    .split("\n")
    .filter((l) => l.startsWith("c"))
    .map((l) => l.slice(1));
}

async function waitHealthy() {
  const start = Date.now();
  while (Date.now() - start < HEALTH_TIMEOUT_MS) {
    const status = spawnSync(
      "docker",
      ["inspect", "-f", "{{.State.Health.Status}}", CONTAINER],
      { encoding: "utf8" },
    ).stdout.trim();
    if (status === "healthy") return;
    if (status === "unhealthy") break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  run("docker", ["logs", "--tail", "40", CONTAINER]);
  fail(
    "The container did not become healthy. Its last log lines are above; the backup in .backups/ is untouched.",
  );
}

const port = portFromEnv();
if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
  fail("Docker is not running. Start Docker Desktop and run this again.");
}

if (containerExists()) {
  // The backup runs tar inside the container, so a stopped one is started first.
  if (
    read("docker", ["inspect", "-f", "{{.State.Running}}", CONTAINER]) !==
    "true"
  ) {
    step("Starting the stopped container for the backup");
    run("docker", ["start", CONTAINER], { stdio: "ignore" });
  }
  step("Backing up the data volume");
  mkdirSync(".backups", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backup = join(".backups", `docker-open_seo_data-${stamp}.tgz`);
  writeFileSync(
    backup,
    execFileSync(
      "docker",
      ["exec", CONTAINER, "tar", "czf", "-", "-C", DATA_DIR, "."],
      { maxBuffer: 1 << 30 },
    ),
  );
  console.log(`  ${backup}`);

  step("Checking migrations on a copy of the Docker database");
  checkMigrationsOnCopy();
}

step("Building open-seo:local");
run("docker", [
  "build",
  "-f",
  "deploy/docker/Dockerfile",
  "-t",
  "open-seo:local",
  ".",
]);

const others = portHolder(port).filter(
  (c) => !/docker|vpnkit|com\.docke/i.test(c),
);
if (others.length) {
  fail(
    `Port ${port} is taken by ${others.join(", ")} (often a dev server). Stop it; the dev server belongs on another port.`,
  );
}

step("Starting the container (it applies migrations on start)");
run("docker", ["compose", "up", "-d"]);

step("Waiting until it is healthy");
await waitHealthy();
const published = read("docker", ["port", CONTAINER]);
if (!published.includes(`127.0.0.1:${port}`)) {
  fail(
    `The container runs but is not published on 127.0.0.1:${port} (docker port: "${published || "none"}").`,
  );
}
console.log(`\n✓ OpenSEO is running at http://localhost:${port}`);
