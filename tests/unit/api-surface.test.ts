import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { GET as discover } from "@/app/api/v1/route";
import { GET as openapi } from "@/app/api/v1/openapi.json/route";

const apiRoot = resolve(import.meta.dirname, "../../src/app/api");
const serviceRoot = join(apiRoot, "v1");
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

function routes(directory = serviceRoot): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? routes(file) : entry.name === "route.ts" ? [file] : [];
  });
}

function routeOperations() {
  return routes().flatMap(file => {
    const path = "/" + relative(serviceRoot, file).replace(/(?:^|\/)route\.ts$/, "").replace(/\[(\w+)\]/g, "{$1}");
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    return source.statements.flatMap(statement => {
      if (!ts.canHaveModifiers(statement) || !ts.getModifiers(statement)?.some(item => item.kind === ts.SyntaxKind.ExportKeyword)) return [];
      const names = ts.isFunctionDeclaration(statement) ? [statement.name?.text] : ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.map(item => ts.isIdentifier(item.name) ? item.name.text : undefined) : [];
      return names.filter((name): name is string => Boolean(name && methods.has(name))).map(name => `${name} ${path}`);
    });
  });
}

describe("single Service API contract", () => {
  it("publishes exactly the implemented V1 operations with no per-operation server overrides", async () => {
    expect(readdirSync(apiRoot).filter(name => /^v\d+$/.test(name))).toEqual(["v1"]);
    const document = await openapi(new Request("https://envoy.test/api/v1/openapi.json")).json();
    expect(document.servers).toEqual([{ url: "https://envoy.test/api/v1" }]);
    const published = Object.entries(document.paths).flatMap(([path, item]) => {
      expect(item).not.toHaveProperty("servers");
      return Object.entries(item as Record<string, unknown>).filter(([method]) => methods.has(method.toUpperCase())).map(([method, operation]) => {
        expect(operation).not.toHaveProperty("servers");
        return `${method.toUpperCase()} ${path}`;
      });
    });
    // The schema document endpoint is validated by this test itself.
    expect(published.sort()).toEqual(routeOperations().filter(item => item !== "GET /openapi.json").sort());
    expect(routeOperations()).toHaveLength(34);
  });

  it("discovers resources only through the shared V1 prefix", async () => {
    const document = await discover(new Request("https://envoy.test/api/v1")).json();
    expect(document.version).toBe("v1");
    expect(document.openapi).toBe("https://envoy.test/api/v1/openapi.json");
    const implemented = routeOperations();
    for (const url of Object.values(document.resources) as string[]) {
      expect(url).toMatch(/^https:\/\/envoy\.test\/api\/v1\//);
      expect(implemented.map(item => item.slice(item.indexOf(" ") + 1))).toContain(decodeURIComponent(new URL(url).pathname).slice("/api/v1".length));
    }
  });
});
