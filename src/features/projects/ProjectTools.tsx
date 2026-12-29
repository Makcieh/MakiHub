import { useState } from "react";
import { X } from "lucide-react";
import { Field, Icon } from "../../components/ui";
import { data, notify, update, useHub, visit } from "../../stores/hub";
import { native } from "../../lib/desktop";
import { web, type Project } from "../../lib/model";
import { playList } from "../../stores/player";
export function ProjectTools({
  project: p,
  linked,
}: {
  project: Project;
  linked: boolean;
}) {
  const [name, set] = useState(""),
    [url, link] = useState(""),
    [status, report] = useState("");
  const { playlists, sessions = [] } = useHub((s) => s.data);
  const { links = [], milestones = [] } = p;
  function patch(changes: Partial<Project>) {
    update({
      projects: data().projects.map((x) =>
        x.id === p.id ? { ...x, ...changes } : x,
      ),
    });
  }
  async function inspect() {
    report("Checking…");
    try {
      report(
        await native<string>("workspace_status", {
          project: p.id,
          port: p.port ?? null,
        }),
      );
    } catch (e) {
      report(String(e));
    }
  }
  async function launch() {
    try {
      const dir = await native<string | null>("workspace", {
        project: p.id,
        action: "code",
      });
      if (!dir) throw Error("Link a folder first.");
      const l = playlists.find((x) => x.id === p.playlist);
      if (l) playList(l);
      if (p.port) await inspect();
    } catch (e) {
      notify(e);
    }
  }
  return (
    <section className="project-tools">
      <h3>
        Project plan ·{" "}
        {Math.floor(
          sessions
            .filter((x) => x.projectId === p.id)
            .reduce((n, x) => n + x.seconds, 0) / 60,
        )}{" "}
        focus minutes
      </h3>
      <div className="task-fields">
        <Field label="Deadline">
          <input
            type="date"
            value={p.deadline ?? ""}
            onChange={(e) => patch({ deadline: e.target.value || undefined })}
          />
        </Field>
        <Field label="Project playlist">
          <select
            value={p.playlist ?? ""}
            onChange={(e) => patch({ playlist: e.target.value || undefined })}
          >
            <option value="">No playlist</option>
            {playlists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {linked && (
        <>
          <div className="row flex-wrap">
            <button className="secondary" onClick={launch}>
              Open VS Code &amp; playlist
            </button>
            <button className="secondary" onClick={inspect}>
              Check Git &amp; server
            </button>
          </div>
          <Field label="Local development port">
            <input
              placeholder="e.g. 5173"
              type="number"
              min="1"
              max="65535"
              value={p.port ?? ""}
              onChange={(e) => {
                report("");
                patch({
                  port:
                    Math.min(65535, Math.floor(Number(e.target.value))) > 0
                      ? Math.min(65535, Math.floor(Number(e.target.value)))
                      : undefined,
                });
              }}
            />
          </Field>
          {status && <p role="status">{status}</p>}
        </>
      )}
      {milestones.map((m, i) => (
        <div key={i} className="row">
          <input
            type="checkbox"
            aria-label={m.name}
            checked={m.done}
            onChange={() =>
              patch({
                milestones: milestones.map((x, j) =>
                  i === j ? { ...x, done: !x.done } : x,
                ),
              })
            }
          />
          <span className="flex-1">{m.name}</span>
          <Icon
            icon={X}
            label="Remove milestone"
            onClick={() =>
              patch({ milestones: milestones.filter((_, j) => j !== i) })
            }
          />
        </div>
      ))}
      {links.map((l, i) => (
        <div className="row between" key={i}>
          <button className="on" onClick={() => visit(l.url)}>
            {l.name}
          </button>
          <Icon
            icon={X}
            label="Remove bookmark"
            onClick={() => patch({ links: links.filter((_, j) => i !== j) })}
          />
        </div>
      ))}
      <div className="row">
        <input
          placeholder="Milestone or link name"
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <input
          placeholder="Optional URL"
          value={url}
          onChange={(e) => link(e.target.value)}
        />
        <button
          className="secondary"
          disabled={!name.trim() || (!!url && !web(url))}
          onClick={() => {
            if (url) patch({ links: [...links, { name: name.trim(), url }] });
            else
              patch({
                milestones: [...milestones, { name: name.trim(), done: false }],
              });
            set("");
            link("");
          }}
        >
          Add
        </button>
      </div>
    </section>
  );
}
