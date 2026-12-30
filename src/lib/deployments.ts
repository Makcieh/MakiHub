import type { Project } from "./model";
import { native } from "./desktop";
import { data, reminder } from "../stores/hub";

const last = new Map<string, string>();
let running = false;
async function latest(p: Project) {
  if (p.sourceId?.includes("/pages/")) {
    const rows = await native<{ date: string; state: string; title: string }[]>(
      "page_history",
      { source: p.sourceId },
    );
    return rows[0]
      ? rows[0].date + " · " + rows[0].title + " · " + rows[0].state
      : "";
  }
  if (!p.repo) return "";
  const repo = new URL(p.repo);
  const path = repo.pathname.replace(/\/$/, "").replace(/\.git$/, "");
  if (repo.hostname !== "github.com" || !/^\/[\w.-]+\/[\w.-]+$/.test(path))
    return "";
  const base = "https://api.github.com/repos" + path + "/deployments";
  async function get(url: string) {
    const r = await fetch(url, {
      credentials: "omit",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error("Cannot read deployments");
    return (await r.json())[0];
  }
  const deployment = await get(base + "?per_page=1");
  if (!Number.isSafeInteger(deployment?.id)) return "";
  const status = await get(base + "/" + deployment.id + "/statuses?per_page=1");
  return (
    deployment.environment +
    " · " +
    String(deployment.sha).slice(0, 7) +
    " · " +
    (status?.state ?? "created") +
    " · " +
    deployment.id
  );
}
export async function watchDeployments() {
  if (running) return;
  running = true;
  try {
    const projects = data().projects.filter((p) => p.watchDeploy);
    for (const p of projects) {
      try {
        const key = [p.id, p.repo, p.sourceId].join("|");
        const state = await latest(p);
        if (
          !data().projects.some(
            (v) =>
              v.id === p.id &&
              v.watchDeploy &&
              v.repo === p.repo &&
              v.sourceId === p.sourceId,
          )
        )
          continue;
        if (last.has(key) && state && last.get(key) !== state)
          reminder(p.name + " · " + state);
        last.set(key, state);
      } catch {
        /* Keep the last known deployment if the host is offline. */
      }
    }
  } finally {
    running = false;
  }
}
