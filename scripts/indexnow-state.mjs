import { execFileSync } from "node:child_process";

const REF = "refs/heads/indexnow-state";
function git(args, input) {
  return execFileSync("git", args, { input, encoding: "utf8", timeout: 30_000 }).trim();
}

export function mainRevision() {
  return git(["ls-remote", "--exit-code", "origin", "refs/heads/main"]).split("\t")[0];
}

// The state branch contains a single JSON file. Each push must fast-forward the
// state we read, so even an overlapping or interrupted runner cannot rewind it.
export function openState() {
  let previous;
  let state = { submitted: null, bootstrap: null, retryAt: 0 };
  if (git(["ls-remote", "origin", REF])) {
    git(["fetch", "--no-tags", "origin", REF]);
    previous = git(["rev-parse", "FETCH_HEAD"]);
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
      git(["push", "--force-with-lease=" + REF + ":" + (previous ?? ""), "origin", commit + ":" + REF]);
      previous = commit;
      Object.assign(state, next);
    },
  };
}
