import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { collectUrls, ORIGIN } from "../track-page-changes.mjs";
import { submitToBing, waitForDeployment } from "../submit-to-bing.mjs";

const cli = fileURLToPath(new URL("../submit-to-bing.mjs", import.meta.url));
const app = "src/app/[lang]/";
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "gallery-indexnow-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (file, text = "") => {
    mkdirSync(join(cwd, dirname(file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  };
  const commit = () => {
    git("add", "src");
    git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  };
  git("init", "-qb", "main");
  write("src/app/i18n/locales.js", 'export const SUPPORTED_LANGUAGES = ["en","zh"]');
  for (const page of ["games", "games/minesweeper", "blog", "blog/[slug]", "tools", "tools/datecalculator"]) {
    write(app + page + "/page.js", 'const metadata = {updatedDate:"2024-11-24"}');
  }
  write("src/app/zh-TW/tools/datecalculator/page.js");
  write("src/posts/old/en.md", "---\ndate: 2020-01-01\n---\nOriginal");
  const initial = commit();
  const paths = (base, bootstrap) => collectUrls({ cwd, base, bootstrap }).urls.map(url => new URL(url).pathname);
  return { cwd, git, write, commit, initial, paths };
}

test("feature change selects old-dated pages and category lists across a UTC boundary", t => {
  const repo = fixture(t);
  repo.write(app + "games/minesweeper/logic.js", "updated");
  repo.commit();
  assert.deepEqual(repo.paths(repo.initial), ["/en/games", "/en/games/minesweeper", "/zh/games", "/zh/games/minesweeper"]);
  assert.deepEqual(repo.paths("HEAD"), []);
});

test("an edit to an old English post selects that article and its list", t => {
  const repo = fixture(t);
  repo.write("src/posts/old/en.md", "---\ndate: 2020-01-01\n---\nEdited");
  repo.commit();
  assert.deepEqual(repo.paths(repo.initial), ["/en/blog", "/en/blog/old"]);
});

test("shared date calculator implementation includes the independent Taiwan route", t => {
  const repo = fixture(t);
  repo.write(app + "tools/datecalculator/logic.js", "changed");
  repo.commit();
  assert.ok(repo.paths(repo.initial).includes("/zh-TW/tools/datecalculator"));
});

test("intermediate deleted page, post and dynamic ID survive retries and bootstrap", t => {
  const repo = fixture(t);
  const config = app + "tools/gendocx/templates.js";
  const page = app + "games/new/page.js";
  const post = "src/posts/transient/zh.md";
  repo.write(page);
  repo.write(post);
  repo.write(app + "tools/gendocx/temp/[id]/page.js");
  repo.write(config, "const documentTemplates = [{id:'gone'}];");
  repo.commit();
  rmSync(join(repo.cwd, page));
  rmSync(join(repo.cwd, post));
  repo.write(config, "const documentTemplates = [{id:'new'}];");
  repo.commit();
  for (const paths of [repo.paths(repo.initial), repo.paths(null, repo.initial)]) {
    for (const path of ["/en/games/new", "/zh/blog/transient", "/en/tools/gendocx/temp/gone", "/zh/tools/gendocx/temp/new"]) {
      assert.ok(paths.includes(path), path);
    }
  }
});

test("shared components notify all pages and an unknown dynamic route stops planning", t => {
  const repo = fixture(t);
  repo.write("src/app/components/Navigation.js");
  repo.commit();
  assert.deepEqual(repo.paths(repo.initial), repo.paths(null));
  repo.write(app + "tools/new/[slug]/page.js");
  repo.commit();
  assert.throws(() => repo.paths(repo.initial), /Unsupported page route/);
});

test("invalid URLs are rejected before sending any batch", async () => {
  let calls = 0;
  await assert.rejects(submitToBing([ORIGIN, "https://elsewhere.example"], { request() { calls++; } }));
  assert.equal(calls, 0);
});

test("deduplicates, batches at 10,000 and accepts 200 and 202", async () => {
  const urls = Array.from({ length: 10001 }, (_, i) => ORIGIN + "/" + i);
  const sizes = [];
  await submitToBing([...urls, urls[0]], {
    request(url, init) {
      const data = JSON.parse(init.body);
      sizes.push(data.urlList.length);
      assert.equal(data.keyLocation, ORIGIN + "/" + data.key + ".txt");
      return new Response(null, { status: sizes.length === 1 ? 200 : 202 });
    }, onAttempt() {},
  });
  assert.deepEqual(sizes, [10000, 1]);
});

for (const status of [400, 403, 422, 408, 429, 500, 503, "network reset"]) {
  test("bounded attempts and failure propagation for " + status, async () => {
    let attempts = 0;
    await assert.rejects(submitToBing([ORIGIN], {
      request() {
        attempts++;
        if (typeof status === "string") throw new Error(status);
        return new Response(null, { status });
      }, wait() {}, onAttempt() {},
    }), /submission failed/);
    assert.equal(attempts, [400, 403, 422].includes(status) ? 1 : 4);
  });
}

for (const header of ["300", new Date(Date.now() + 300000).toUTCString()]) {
  test("preserves a long Retry-After deadline " + header, async () => {
    let deadline;
    await assert.rejects(submitToBing([ORIGIN], {
      request: () => new Response(null, { status: 429, headers: { "retry-after": header } }),
      onCooldown(value) { deadline = value; }, onAttempt() {},
    }), /429/);
    assert.ok(deadline > Date.now() + 200000);
  });
}

test("CLI uses a durable checkpoint, verifies production before POST and resumes after failure", t => {
  const repo = fixture(t);
  const remote = join(repo.cwd, "remote.git");
  repo.git("init", "--bare", "-q", remote);
  repo.git("remote", "add", "origin", remote);
  repo.git("push", "origin", "main");
  const fake = join(repo.cwd, "fake-fetch.mjs");
  repo.write("fake-fetch.mjs", `
    import {appendFileSync} from "node:fs";
    globalThis.fetch = async (url, init) => {
      if (init.method === "POST") {
        appendFileSync("calls", JSON.stringify(JSON.parse(init.body).urlList) + "\\n");
        return new Response(null, {status:Number(process.env.MOCK_STATUS), headers:process.env.MOCK_STATUS === "429" ? {"retry-after":"300"} : {}});
      }
      const path = new URL(url).pathname;
      if (path === "/files/site-revision.txt") return new Response(process.env.GITHUB_SHA);
      if (path.endsWith(".txt")) return new Response(path.slice(1,-4));
      throw new Error("Unexpected GET " + url);
    };
  `);
  const run = (head, status, ...args) => spawnSync(process.execPath, ["--import", fake, cli, "--ci", "--audit", "audit", ...args], {
    cwd: repo.cwd, encoding: "utf8", env: { ...process.env, GITHUB_SHA: head, GITHUB_REF: "refs/heads/main", MOCK_STATUS: String(status) },
  });
  const state = () => JSON.parse(repo.git("--git-dir=" + remote, "show", "refs/notes/indexnow-state:state.json"));
  assert.equal(run(repo.initial, 200, "--dry-run").status, 0);
  assert.throws(state);
  assert.equal(run(repo.initial, 403).status, 1);
  assert.equal(state().submitted, null);
  assert.equal(state().bootstrap, repo.initial);
  // Recreate the original remote layout after a partial submission.
  const notes = "refs/notes/indexnow-state";
  const legacy = "refs/heads/indexnow-state";
  const remoteGit = (...args) => repo.git("--git-dir=" + remote, ...args);
  assert.equal(remoteGit("for-each-ref", "--format=%(refname)", "refs/heads"), "refs/heads/main");
  const oldTip = remoteGit("rev-parse", notes);
  remoteGit("update-ref", legacy, oldTip);
  remoteGit("update-ref", "-d", notes);
  const success = run(repo.initial, 202);
  assert.equal(success.status, 0, success.stderr);
  assert.equal(state().submitted, repo.initial);
  assert.equal(remoteGit("rev-parse", notes + "^"), oldTip);
  assert.equal(remoteGit("rev-parse", legacy), oldTip);
  assert.equal(run(repo.initial, 403).status, 0);
  assert.equal(readFileSync(join(repo.cwd, "calls"), "utf8").trim().split("\n").length, 2);
  repo.write(app + "games/minesweeper/logic.js", "updated");
  const next = repo.commit();
  assert.equal(run(next, 200).status, 1); // not the remote main revision
  repo.git("push", "origin", "main");
  assert.equal(run(next, 429).status, 1);
  assert.ok(state().retryAt > Date.now());
  assert.match(run(next, 200).stderr, /cooldown/);
  assert.equal(state().submitted, repo.initial);
  assert.equal(readFileSync(join(repo.cwd, "calls"), "utf8").trim().split("\n").length, 3);
});

test("deployment gate waits for the published SHA and checks the exact key URL", async () => {
  let polls = 0;
  const urls = [];
  await waitForDeployment("release", {
    currentMain: () => "release",
    read(url) {
      urls.push(new URL(url).pathname);
      if (url.endsWith(".txt")) return "90d513c720ec40e3a57f488239db260c";
      return ++polls === 1 ? "old" : "release";
    },
    wait() {},
  });
  assert.deepEqual(urls, ["/files/site-revision.txt", "/files/site-revision.txt", "/90d513c720ec40e3a57f488239db260c.txt"]);
  await assert.rejects(waitForDeployment("release", { currentMain: () => "newer" }), /Newer main revision/);
});

test("failure after an accepted batch still rejects the whole submission", async () => {
  const urls = Array.from({ length: 10001 }, (_, i) => ORIGIN + "/" + i);
  const receipts = [];
  await assert.rejects(submitToBing(urls, {
    request: () => new Response(null, { status: receipts.length ? 422 : 200 }),
    onAttempt: result => receipts.push(result),
  }), /422/);
  assert.deepEqual(receipts.map(r => [r.batch, r.status]), [[1, 200], [2, 422]]);
});

test("config-only changes select added, modified and removed IDs plus the listing pages", t => {
  const repo = fixture(t);
  const config = app + "tools/gendocx/templates.js";
  for (const page of ["tools/gendocx", "tools/gendocx/temp", "tools/gendocx/temp/[id]"]) repo.write(app + page + "/page.js");
  repo.write(config, "const documentTemplates = [{id:'same'},{id:'edit',v:1},{id:'old'}]");
  const base = repo.commit();
  repo.write(config, "const documentTemplates = [{id:'same'},{id:'edit',v:2},{id:'new'}]");
  repo.commit();
  for (const lang of ["en", "zh"]) {
    const paths = repo.paths(base).filter(p => p.startsWith("/" + lang + "/"));
    assert.deepEqual(paths, ["tools", "tools/gendocx", "tools/gendocx/temp", "tools/gendocx/temp/edit",
      "tools/gendocx/temp/new", "tools/gendocx/temp/old"].map(p => "/" + lang + "/" + p));
  }
});

test("an imperative config change cannot silently drop a dynamic ID", t => {
  const repo = fixture(t);
  repo.write(app + "tools/gendocx/temp/[id]/page.js");
  repo.write(app + "tools/gendocx/templates.js", "const documentTemplates=[]; documentTemplates.push({id:'new'});");
  repo.commit();
  assert.throws(() => repo.paths(repo.initial), /Cannot statically enumerate documentTemplates/);
});

test("a transient response followed by acceptance respects Retry-After", async () => {
  const delays = [];
  const statuses = [429, 202];
  await submitToBing([ORIGIN], {
    request: () => new Response(null, { status: statuses.shift(), headers: { "retry-after": "5" } }),
    wait: ms => delays.push(ms), onAttempt() {},
  });
  assert.equal(delays.length, 1);
  assert.ok(delays[0] > 4000 && delays[0] <= 5000);
});
