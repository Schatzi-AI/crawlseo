// Fail-fast environment check, run by the container CMD before `prisma migrate deploy`
// and `node server.js`.
//
// Why: lib/auth.ts throws at module evaluation when the Google OAuth client is missing,
// so every page answers 500 while /api/health still answers 200 and the container
// reports healthy. Exiting here turns that silent failure into a crash-looping
// container with a one-line reason in the deploy log.
//
// Only variable NAMES are ever printed, never values.

const PLACEHOLDERS = new Set([
  "your-client-id-here",
  "your-client-secret-here",
  "generate-with-openssl-rand-hex-32",
  "change-me-to-random-string",
  "changeme",
  "change-me",
]);

function isSet(env, name) {
  const value = env[name];
  return typeof value === "string" && value.trim() !== "" && !PLACEHOLDERS.has(value.trim());
}

/**
 * @param {Record<string, string | undefined>} env
 * @returns {string[]} one human-readable problem per missing or placeholder setting
 */
export function checkEnv(env) {
  const problems = [];

  for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    if (!isSet(env, name)) {
      problems.push(
        `${name} is missing or still a placeholder. Create a Google OAuth client ` +
          `(scopes: openid, email, profile, webmasters.readonly) and set it, ` +
          `otherwise every page returns 500 while /api/health stays green.`
      );
    }
  }

  if (!isSet(env, "NEXTAUTH_SECRET") && !isSet(env, "AUTH_SECRET")) {
    problems.push("NEXTAUTH_SECRET (or AUTH_SECRET) is missing or still a placeholder. Generate one with: openssl rand -hex 32");
  }

  if (!isSet(env, "DATABASE_URL")) {
    problems.push("DATABASE_URL is missing.");
  }

  return problems;
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @param {(line: string) => void} [log]
 * @returns {number} process exit code
 */
export function run(env = process.env, log = console.error) {
  const problems = checkEnv(env);
  if (problems.length === 0) return 0;
  log("crawlseo startup check FAILED. Refusing to start:");
  for (const problem of problems) log(`  - ${problem}`);
  return 1;
}

import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(run());
}
