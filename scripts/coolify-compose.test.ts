import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const compose = readFileSync(resolve(__dirname, "../docker-compose.coolify.yml"), "utf8");
const dockerfile = readFileSync(resolve(__dirname, "../Dockerfile"), "utf8");
const lines = compose.split("\n").filter((l) => !l.trim().startsWith("#"));

describe("docker-compose.coolify.yml", () => {
  it("GIVEN the compose file WHEN reading image refs THEN none uses :latest or an untagged image", () => {
    const images = lines.filter((l) => /^\s+image:/.test(l)).map((l) => l.split("image:")[1].trim());
    expect(images).toEqual(["crawlseo:0.1.0-schatzi", "postgres:16.16-alpine3.25"]);
    expect(lines.join("\n")).not.toMatch(/:latest/);
  });

  it("GIVEN the compose file WHEN reading it THEN no host port is published", () => {
    expect(lines.some((l) => /^\s+ports:/.test(l))).toBe(false);
  });

  it("GIVEN the compose file WHEN reading it THEN the app passes the Google OAuth client from the environment", () => {
    expect(compose).toContain("GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}");
    expect(compose).toContain("GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}");
  });

  it("GIVEN the compose file WHEN reading it THEN the database password has no default", () => {
    expect(compose).not.toMatch(/POSTGRES_PASSWORD:-/);
    expect(compose).toContain("POSTGRES_PASSWORD:?");
  });
});

describe("Dockerfile", () => {
  it("GIVEN the Dockerfile WHEN reading the base image THEN it is pinned to an exact version", () => {
    expect(dockerfile.split("\n")[0]).toBe("FROM node:22.24.0-alpine3.25 AS base");
  });

  it("GIVEN the Dockerfile WHEN reading CMD THEN the startup check runs before migrate and server", () => {
    const cmd = dockerfile.split("\n").find((l) => l.startsWith("CMD"))!;
    const check = cmd.indexOf("scripts/startup-check.mjs");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(cmd.indexOf("migrate deploy"));
    expect(cmd.indexOf("migrate deploy")).toBeLessThan(cmd.indexOf("node server.js"));
  });

  it("GIVEN the Dockerfile WHEN reading the runner stage THEN the check script is copied into the image", () => {
    expect(dockerfile).toContain("COPY --from=builder /app/scripts/startup-check.mjs ./scripts/startup-check.mjs");
  });
});
