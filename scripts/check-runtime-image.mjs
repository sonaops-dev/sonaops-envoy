import { access } from "node:fs/promises";
const paths = ["server.js", "scripts/migrate.ts", "scripts/retention.ts", "scripts/callback-cutover.ts", "scripts/require-production-storage.sh", "node_modules/tsx/dist/cli.mjs", "db/schema.sql", "db/migrations/checksums.json"];
await Promise.all(paths.map(path => access(path)));
await import("bullmq");
await import("pg");
console.log("Runtime files and queue/database dependencies are present");
