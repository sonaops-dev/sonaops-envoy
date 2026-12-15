import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { expect, it } from "vitest";

const guard = resolve("scripts/require-production-storage.sh");
it("runs only the exact migration command without storage or application secrets", () => {
  const directory=mkdtempSync(join(tmpdir(),"envoy-entrypoint-"));
  try {
    mkdirSync(join(directory,"bin"));
    const node=join(directory,"bin/node");
    writeFileSync(node, "#!/bin/sh\nprintf '%s\\n' \"$@\"\n");chmodSync(node,0o700);
    const env: NodeJS.ProcessEnv={PATH:join(directory,"bin")+":"+process.env.PATH,NODE_ENV:"production",DATABASE_URL:"postgresql://database.test/envoy"};
    expect(execFileSync("sh",[guard,"node","node_modules/tsx/dist/cli.mjs","scripts/migrate.ts"],{env,encoding:"utf8"})).toContain("scripts/migrate.ts");
    for(const args of [
      ["node","server.js"],
      ["node","node_modules/tsx/dist/cli.mjs","src/worker/index.ts"],
      ["node","node_modules/tsx/dist/cli.mjs","scripts/migrate.ts","--extra"],
      ["node","node_modules/tsx/dist/cli.mjs","scripts/retention.ts"],
    ]) expect(spawnSync("sh",[guard,...args],{env}).status).toBe(1);
    expect(spawnSync("sh",[guard,"node","node_modules/tsx/dist/cli.mjs","scripts/migrate.ts"],{env:{...env,DATABASE_URL:""}}).status).toBe(1);
    expect(execFileSync("sh",[guard,"node","server.js"],{env:{...env,OBJECT_STORAGE_DRIVER:"s3",OBJECT_STORAGE_BUCKET:"bucket",OBJECT_STORAGE_REGION:"auto"},encoding:"utf8"})).toContain("server.js");
  } finally {rmSync(directory,{recursive:true,force:true});}
});
