import { execFileSync } from "node:child_process";

const REF = "refs/notes/indexnow-state";
const LEGACY_REF = "refs/heads/indexnow-state";
function git(args, input) {
  return execFileSync("git", args, { input, encoding: "utf8", timeout: 30_000 }).trim();
}

export function mainRevision() {
  return git(["ls-remote", "--exit-code", "origin", "refs/heads/main"]).split("\t")[0];
}

// Keep the checkpoint outside the branch and tag namespaces watched by build services.
// On migration, use the legacy commit as the first parent but lease an absent new ref.
export function openState() {
  let previous;
  let expected = "";
  let state = { submitted: null, bootstrap: null, retryAt: 0 };
  const remoteRefs = git(["ls-remote", "--refs", "origin", REF, LEGACY_REF])
    .split("\n").map(line => line.split("\t")[1]);
  const source = remoteRefs.includes(REF) ? REF : LEGACY_REF;
  if (remoteRefs.includes(source)) {
    git(["fetch", "--no-tags", "origin", source]);
    previous = git(["rev-parse", "FETCH_HEAD"]);
    if (source === REF) expected = previous;
    state = JSON.parse(git(["show", previous + ":state.json"]));
    const sha = /^[0-9a-f]{40}$/;
    if (!(sha.test(state.submitted) || state.submitted === null && sha.test(state.bootstrap)) ||
        !Number.isSafeInteger(state.retryAt) || state.retryAt < 0) throw new Error("Invalid IndexNow checkpoint");
  }
  return {
    state,
    save(next) {
      const blob = git(["hash-object", "-w", "--stdin"], JSON.stringify(next) + "\n");
      const tree = git(["mktree"], "100644 blob " + blob + "\tstate.json\n");
      const parents = previous ? ["-p", previous] : [];
      const commit = git(["-c", "user.name=github-actions[bot]", "-c",
        "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "commit-tree", tree, ...parents, "-m", "Update IndexNow submission state"]);
      git(["push", "--force-with-lease=" + REF + ":" + expected, "origin", commit + ":" + REF]);
      expected = commit;
      previous = commit;
      Object.assign(state, next);
    },
  };
}
