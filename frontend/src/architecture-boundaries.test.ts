import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sourceRoot = fileURLToPath(new URL(".", import.meta.url));

async function collectTypeScriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return collectTypeScriptFiles(path);
      return /\.(?:ts|tsx)$/u.test(entry.name) &&
        !entry.name.endsWith(".test.ts") &&
        !entry.name.endsWith(".test.tsx")
        ? [path]
        : [];
    }),
  );
  return nested.flat();
}

describe("frontend server and browser boundaries", () => {
  it("keeps server transport and infrastructure out of Client Components", async () => {
    const files = await collectTypeScriptFiles(sourceRoot);
    const clientFiles = await Promise.all(
      files.map(async (path) => ({
        path,
        source: await readFile(path, "utf8"),
      })),
    );

    for (const { path, source } of clientFiles) {
      if (!/^\s*["']use client["'];/u.test(source)) continue;

      expect(source, path).not.toMatch(
        /(?:@\/lib\/server|from\s+["'][^"']*\/server\/api["'])/u,
      );
      expect(source, path).not.toMatch(
        /SQUADRA_API_URL|SQUADRA_API_IAM_AUDIENCE|AUTH0_CLIENT_SECRET|AUTH0_SECRET/u,
      );
      expect(source, path).not.toMatch(/fetch\s*\(\s*["'`]https?:\/\//u);
      expect(source, path).not.toMatch(/Authorization\s*:\s*["'`]Bearer\s/u);
    }
  });

  it("keeps browser direct fetch calls routed to local BFF paths only", async () => {
    const files = await collectTypeScriptFiles(sourceRoot);
    for (const path of files) {
      const source = await readFile(path, "utf8");
      if (!/^\s*["']use client["'];/u.test(source)) continue;

      const calls = [
        ...source.matchAll(/(?:fetch|fetchBff)\s*\(\s*([^,\n)]+)/gu),
      ];
      for (const [call] of calls) {
        expect(call, path).toContain("fetchBff(");
      }
    }
  });
});
