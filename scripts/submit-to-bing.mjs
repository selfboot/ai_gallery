import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { collectUrls, ORIGIN } from "./track-page-changes.mjs";
import { mainRevision, openState } from "./indexnow-state.mjs";

const KEY = "90d513c720ec40e3a57f488239db260c";
const KEY_LOCATION = ORIGIN + "/" + KEY + ".txt";
const ENDPOINT = "https://api.indexnow.org/IndexNow";

function retryTime(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Date.now() + Number(value) * 1000;
  return Date.parse(value) || 0;
}

export async function submitToBing(urls, {
  request = fetch, wait = sleep, onAttempt = console.log, onCooldown = () => {}, beforeRequest = () => {},
} = {}) {
  const unique = [...new Set(urls)];
  for (const url of unique) {
    const parsed = new URL(url);
    if (parsed.origin !== ORIGIN || parsed.username || parsed.password || parsed.hash) {
      throw new Error("Invalid IndexNow URL: " + url);
    }
  }
  for (let i = 0; i < unique.length; i += 10000) {
    const body = JSON.stringify({ host: new URL(ORIGIN).host, key: KEY,
      keyLocation: KEY_LOCATION, urlList: unique.slice(i, i + 10000) });
    for (let attempt = 1; attempt <= 4; attempt++) {
      await beforeRequest();
      let response, message;
      try {
        response = await request(ENDPOINT, { method: "POST", redirect: "error", body,
          headers: { "Content-Type": "application/json; charset=utf-8" }, signal: AbortSignal.timeout(15000) });
      } catch (error) { message = error.message; }
      const status = response?.status;
      const retryAt = retryTime(response?.headers.get("retry-after"));
      const retryable = !response || status === 408 || status === 429 || status >= 500;
      // Persist server deadlines before recording the attempt or sleeping.
      if (retryable && retryAt > Date.now()) await onCooldown(retryAt);
      onAttempt({ batch: 1 + i / 10000, attempt, status, message, retryAt, time: new Date().toISOString() });
      await response?.body?.cancel();
      if (status === 200 || status === 202) break;
      const delay = Math.max(1000 * 2 ** (attempt - 1), retryAt - Date.now());
      if (!retryable || attempt === 4 || delay > 60_000) {
        throw new Error("IndexNow submission failed: " + (status ?? message));
      }
      await wait(delay);
    }
  }
}

async function readProduction(url) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000), cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Production GET " + url + " returned " + response.status);
  }
  return (await response.text()).trim();
}

export async function waitForDeployment(head, { currentMain = mainRevision, read = readProduction, wait = sleep } = {}) {
  for (let attempt = 1; attempt <= 60; attempt++) {
    if (currentMain() !== head) throw new Error("Newer main revision is queued; keeping checkpoint");
    try {
      if (await read(ORIGIN + "/files/site-revision.txt?revision=" + head + "&t=" + Date.now()) === head) {
        if (await read(KEY_LOCATION) === KEY) return;
        throw new Error("Production key content does not match keyLocation");
      }
    } catch (error) { console.warn(error.message); }
    if (attempt < 60) await wait(15000);
  }
  throw new Error("Timed out waiting for the production revision and key");
}

async function main() {
  const { values } = parseArgs({ options: {
    base: { type: "string" }, head: { type: "string" }, "dry-run": { type: "boolean" },
    ci: { type: "boolean" }, audit: { type: "string" },
  } });
  if (values.ci && (process.env.GITHUB_REF !== "refs/heads/main" || values.base || values.head)) {
    throw new Error("--ci requires the main workflow checkout and its stored checkpoint");
  }
  const store = values.ci ? openState() : null;
  const state = store?.state;
  const plan = collectUrls({ base: state?.submitted ?? values.base, bootstrap: state?.bootstrap,
    head: values.ci ? process.env.GITHUB_SHA : values.head });
  const audit = (name, data) => {
    if (values.audit) {
      mkdirSync(values.audit, { recursive: true });
      writeFileSync(values.audit + "/" + name + ".json", JSON.stringify(data, null, 2) + "\n");
    }
  };
  audit("plan", plan);
  console.log(JSON.stringify(plan, null, 2));
  if (!store || values["dry-run"] || plan.head === state.submitted) return;
  if (plan.urls.length) {
    if (Date.now() < state.retryAt) throw new Error("IndexNow cooldown until " + new Date(state.retryAt).toISOString());
    await waitForDeployment(plan.head);
    if (!state.submitted && !state.bootstrap) store.save({ ...state, bootstrap: plan.head });
    const receipts = [];
    await submitToBing(plan.urls, {
      beforeRequest() {
        if (mainRevision() !== plan.head) throw new Error("main changed before submission");
      },
      onCooldown: retryAt => store.save({ ...state, retryAt }),
      onAttempt(receipt) {
        receipts.push(receipt);
        console.log(receipt);
        audit("receipt", receipts);
      },
    });
  }
  // A no-op can advance main, but it must not clear a server cooldown.
  store.save({ submitted: plan.head, bootstrap: null, retryAt: plan.urls.length ? 0 : state.retryAt });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
