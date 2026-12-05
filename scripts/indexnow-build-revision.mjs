import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

let revision = process.env.WORKERS_CI_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA;
if (!revision) {
  try { revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); }
  catch { console.warn("No Git revision available for the IndexNow deployment check"); }
}
writeFileSync("public/files/site-revision.txt", /^[a-f0-9]{40}$/.test(revision) ? revision + "\n" : "unknown\n");
