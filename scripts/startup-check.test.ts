import { describe, it, expect } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { checkEnv, run } from "./startup-check.mjs";

const VALID = {
  GOOGLE_CLIENT_ID: "1234-abc.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "GOCSPX-real-secret-value",
  NEXTAUTH_SECRET: "a".repeat(64),
  DATABASE_URL: "postgresql://crawlseo:pw@db:5432/crawlseo",
};

const without = (env: Record<string, string>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(env).filter(([k]) => !keys.includes(k)));
const asProcessEnv = (env: Record<string, string>) => env as unknown as NodeJS.ProcessEnv;

const SCRIPT = resolve(__dirname, "startup-check.mjs");

describe("checkEnv", () => {
  it("GIVEN a complete environment WHEN checked THEN there are no problems", () => {
    expect(checkEnv(VALID)).toEqual([]);
  });

  it("GIVEN AUTH_SECRET instead of NEXTAUTH_SECRET WHEN checked THEN there are no problems", () => {
    const rest = without(VALID, "NEXTAUTH_SECRET");
    expect(checkEnv({ ...rest, AUTH_SECRET: "b".repeat(64) })).toEqual([]);
  });

  it("GIVEN GOOGLE_CLIENT_ID unset WHEN checked THEN exactly that variable is reported", () => {
    const rest = without(VALID, "GOOGLE_CLIENT_ID");
    const problems = checkEnv(rest);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^GOOGLE_CLIENT_ID is missing or still a placeholder/);
  });

  it("GIVEN GOOGLE_CLIENT_SECRET empty WHEN checked THEN exactly that variable is reported", () => {
    const problems = checkEnv({ ...VALID, GOOGLE_CLIENT_SECRET: "" });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^GOOGLE_CLIENT_SECRET is missing or still a placeholder/);
  });

  it("GIVEN a whitespace-only GOOGLE_CLIENT_ID WHEN checked THEN it counts as missing", () => {
    const problems = checkEnv({ ...VALID, GOOGLE_CLIENT_ID: "   " });
    expect(problems).toHaveLength(1);
  });

  it("GIVEN the .env.example placeholders WHEN checked THEN both Google variables are reported", () => {
    const problems = checkEnv({
      ...VALID,
      GOOGLE_CLIENT_ID: "your-client-id-here",
      GOOGLE_CLIENT_SECRET: "your-client-secret-here",
    });
    expect(problems).toHaveLength(2);
  });

  it("GIVEN neither NEXTAUTH_SECRET nor AUTH_SECRET WHEN checked THEN the secret is reported", () => {
    const rest = without(VALID, "NEXTAUTH_SECRET");
    const problems = checkEnv(rest);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^NEXTAUTH_SECRET \(or AUTH_SECRET\)/);
  });

  it("GIVEN DATABASE_URL unset WHEN checked THEN it is reported", () => {
    const rest = without(VALID, "DATABASE_URL");
    expect(checkEnv(rest)).toEqual(["DATABASE_URL is missing."]);
  });

  it("GIVEN an empty environment WHEN checked THEN every requirement is reported once", () => {
    expect(checkEnv({})).toHaveLength(4);
  });
});

describe("run", () => {
  it("GIVEN a complete environment WHEN run THEN it returns 0 and logs nothing", () => {
    const lines: string[] = [];
    expect(run(VALID, (l: string) => lines.push(l))).toBe(0);
    expect(lines).toEqual([]);
  });

  it("GIVEN a missing Google secret WHEN run THEN it returns 1 and never prints secret values", () => {
    const lines: string[] = [];
    const code = run({ ...VALID, GOOGLE_CLIENT_SECRET: "" }, (l: string) => lines.push(l));
    expect(code).toBe(1);
    expect(lines[0]).toBe("crawlseo startup check FAILED. Refusing to start:");
    expect(lines.join("\n")).not.toContain(VALID.NEXTAUTH_SECRET);
    expect(lines.join("\n")).not.toContain(VALID.GOOGLE_CLIENT_ID);
  });
});

describe("CLI entry", () => {
  it("GIVEN a complete environment WHEN the script runs as a process THEN it exits 0", () => {
    execFileSync(process.execPath, [SCRIPT], { env: asProcessEnv(VALID) });
  });

  it("GIVEN no Google credentials WHEN the script runs as a process THEN it exits 1 naming both variables on stderr", () => {
    const rest = without(VALID, "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
    const result = spawnSync(process.execPath, [SCRIPT], { env: asProcessEnv(rest), encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("GOOGLE_CLIENT_ID is missing");
    expect(result.stderr).toContain("GOOGLE_CLIENT_SECRET is missing");
  });
});
