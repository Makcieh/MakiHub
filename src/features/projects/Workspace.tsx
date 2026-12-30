import { useState, useEffect } from "react";
import {
  Code2,
  FolderOpen,
  GitBranch,
  Terminal,
  Plus,
  ExternalLink,
  Unlink,
  RefreshCw,
} from "lucide-react";
import { Dialog, Icon, Field, Switch } from "../../components/ui";
import { data, modal, update, useHub, visit } from "../../stores/hub";
import { ProjectTools } from "./ProjectTools";
import { native } from "../../lib/desktop";
import { web } from "../../lib/model";
import { agenda } from "../../lib/tasks";
import { localDay } from "../../lib/plan";

type Release = { title: string; date: string; state: string; url: string };
async function github(repo: string) {
  const path = new URL(repo).pathname.split("/").filter(Boolean);
  const owner = path[0],
    name = path[1]?.replace(/\.git$/, "");
  if (
    !owner ||
    !name ||
    ![owner, name].every(
      (p) => /^[a-zA-Z0-9_.-]+$/.test(p) && p !== "." && p !== "..",
    )
  )
    throw Error("Use a GitHub repository URL.");
  const base = "https://api.github.com/repos/" + owner + "/" + name;
  const get = async (path: string) => {
    const res = await fetch(base + path, {
      credentials: "omit",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok)
      throw Error(
        "GitHub " +
          res.status +
          " · Check public repository access and request limits.",
      );
    return res.json();
  };
  const [runs, deployments, commits] = await Promise.allSettled([
    get("/actions/runs?per_page=8"),
    get("/deployments?per_page=5"),
    get("/commits?per_page=8"),
  ]);
  if (
    runs.status === "rejected" &&
    deployments.status === "rejected" &&
    commits.status === "rejected"
  )
    throw runs.reason;
  const rows: Release[] = [];
  if (commits.status === "fulfilled")
    for (const c of commits.value)
      rows.push({
        title: c.commit.message.split("\n")[0],
        date: c.commit.author.date,
        state: "Commit · " + c.sha.slice(0, 7),
        url: c.html_url,
      });
  if (runs.status === "fulfilled")
    for (const r of runs.value.workflow_runs ?? [])
      rows.push({
        title: r.name,
        date: r.created_at,
        state: r.conclusion ?? r.status,
        url: r.html_url,
      });
  if (deployments.status === "fulfilled")
    for (const d of deployments.value)
      rows.push({
        title: d.environment,
        date: d.created_at,
        state: "Deployment · " + d.sha.slice(0, 7),
        url: "https://github.com/" + owner + "/" + name + "/deployments",
      });
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
export function Workspace({ id }: { id: string }) {
  const p = useHub((s) => s.data.projects.find((p) => p.id === id))!;
  const tasks = useHub((s) => s.data.tasks);
  const [notes, setNotes] = useState(p.notes ?? ""),
    [folder, setFolder] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [script, choose] = useState("dev"),
    [results, show] = useState<Release[]>(),
    [info, setInfo] = useState("");
  const [status, setStatus] = useState("");
  async function local(action: string) {
    fail("");
    try {
      const selected = await native<string | null>("workspace", {
        project: id,
        action,
      });
      if (action === "git") {
        setStatus(selected ?? "");
        return;
      }
      if (action === "pick" || action === "unlink") setStatus("");
      setFolder(selected ?? "");
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    update({
      projects: data().projects.map((x) =>
        x.id === id ? { ...x, opened: Date.now() } : x,
      ),
    });
    void local("read");
  }, [id]);
  const stats = p.checks ?? [],
    git = p.repo && new URL(p.repo).hostname === "github.com",
    pages = p.sourceId?.includes("/pages/");
  async function load() {
    wait(true);
    setInfo("");
    show(undefined);
    const tasks: Promise<Release[]>[] = [];
    if (git) tasks.push(github(p.repo));
    if (pages)
      tasks.push(native<Release[]>("page_history", { source: p.sourceId }));
    const done = await Promise.allSettled(tasks);
    const rows = done.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    show(rows);
    setInfo(
      done
        .flatMap((r) => (r.status === "rejected" ? [String(r.reason)] : []))
        .join(" ") || (!rows.length ? "No deployments or builds found." : ""),
    );
    wait(false);
  }
  function save() {
    if (notes !== p.notes)
      update({
        projects: data().projects.map((v) =>
          v.id === id ? { ...v, notes } : v,
        ),
      });
  }
  const upcoming = agenda(
    tasks.filter((t) => t.projectId === id),
    localDay(),
    null,
  );
  return (
    <Dialog title={p.name} wide>
      <div className="workspace">
        <div className="row">
          <button className="secondary" onClick={() => visit(p.url)}>
            <ExternalLink />
            Open site
          </button>
          {p.repo && (
            <button className="secondary" onClick={() => visit(p.repo)}>
              <GitBranch />
              Repository
            </button>
          )}
          <button
            className="secondary"
            onClick={() =>
              modal({
                kind: "project",
                item: data().projects.find((v) => v.id === id),
              })
            }
          >
            Edit project
          </button>
        </div>
        <ProjectTools project={p} linked={!!folder} />
        <section>
          <div className="row between">
            <h3>Local workspace</h3>
            <button className="secondary" onClick={() => local("pick")}>
              <FolderOpen />
              {folder ? "Change" : "Link folder"}
            </button>
          </div>
          {folder && (
            <>
              <div className="row">
                <small className="truncate flex-1" title={folder}>
                  {folder}
                </small>
                <Icon
                  icon={Unlink}
                  label="Unlink folder"
                  onClick={() => local("unlink")}
                />
              </div>
              <button
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  setStatus("");
                  try {
                    await local("git");
                  } finally {
                    wait(false);
                  }
                }}
              >
                <GitBranch />
                Check Git status
              </button>
              {status && <pre className="git-summary">{status}</pre>}
              <div className="row">
                <button className="secondary" onClick={() => local("folder")}>
                  <FolderOpen />
                  Folder
                </button>
                <button className="secondary" onClick={() => local("code")}>
                  <Code2 />
                  VS Code
                </button>
                <select
                  aria-label="Development script"
                  value={script}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="dev">npm run dev</option>
                  <option value="start">npm start</option>
                </select>
                <button className="primary" onClick={() => local(script)}>
                  <Terminal />
                  Run
                </button>
              </div>
              <p>
                Run scripts only in trusted folders. Press Ctrl+C in the console
                to stop the server.
              </p>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </section>
        <section>
          <Field label="Project notes">
            <textarea
              rows={3}
              placeholder="Release notes, ideas, links…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={save}
            />
          </Field>
          <div className="row between">
            <small>
              {notes !== (p.notes ?? "") ? "Save changes" : "Saved locally"}
            </small>
            <button className="secondary" onClick={save}>
              Save notes
            </button>
          </div>
        </section>
        <section>
          <div className="row between">
            <h3>Tasks</h3>
            <button
              className="secondary"
              onClick={() => modal({ kind: "task", projectId: id })}
            >
              <Plus />
              New task
            </button>
          </div>
          {upcoming.map((e) => (
            <button
              key={e.task.id}
              className="row between w-full"
              onClick={() => modal({ kind: "task", item: e.task })}
            >
              <span className={"truncate " + (e.done ? "line-through" : "")}>
                {e.task.title}
              </span>
              <small>{e.date}</small>
            </button>
          ))}
          {!upcoming.length && <p>No tasks linked yet.</p>}
        </section>
        <section>
          <h3>Uptime history</h3>
          {stats.length ? (
            <>
              <div className="uptime">
                {stats
                  .slice(0, 64)
                  .reverse()
                  .map((s, i) => (
                    <span
                      key={i}
                      className={s.online ? "ok" : ""}
                      title={
                        new Date(s.at).toLocaleString() +
                        " · " +
                        (s.online ? s.latency + " ms" : "Offline")
                      }
                    />
                  ))}
              </div>
              <small>
                {Math.round(
                  (stats.filter((s) => s.online).length / stats.length) * 100,
                )}
                % available over {stats.length} checks · Last{" "}
                {new Date(stats[0].at).toLocaleString()}
              </small>
            </>
          ) : (
            <p>Waiting for the first check.</p>
          )}
        </section>
        <section>
          <div className="row between">
            <h3>Builds & deployments</h3>
            {(git || pages) && (
              <button className="secondary" disabled={busy} onClick={load}>
                <RefreshCw className={busy ? "spin" : ""} />
                Load history
              </button>
            )}
          </div>
          {(pages || git) && (
            <Switch
              label={
                "Notify on " +
                (pages ? "Cloudflare Pages" : "GitHub") +
                " deployment changes"
              }
              value={!!p.watchDeploy}
              onChange={(watchDeploy) =>
                update({
                  projects: data().projects.map((x) =>
                    x.id === id ? { ...x, watchDeploy } : x,
                  ),
                })
              }
            />
          )}
          {p.watchDeploy && (
            <small>
              Checked about every 15 minutes while MakiHub runs. The first check
              establishes a baseline.
            </small>
          )}
          {p.deployment && <p>{p.deployment}</p>}
          {!pages && !git && (
            <p>
              Link a public GitHub repository or sync a Cloudflare Pages project
              to see history.
            </p>
          )}
          {results?.map((r, i) => (
            <button
              className="row between w-full"
              key={i}
              disabled={!r.url || !web(r.url)}
              onClick={() => visit(r.url)}
            >
              <span className="truncate">
                {r.title} · {r.state}
              </span>
              <small>{new Date(r.date).toLocaleDateString()}</small>
            </button>
          ))}
          {info && <p>{info}</p>}
        </section>
      </div>
    </Dialog>
  );
}
