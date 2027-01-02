import { useState } from "react";
import { SlidersHorizontal, ArrowLeftRight } from "lucide-react";
import { z } from "zod";
import { useHub, prefs, notify, modal, update, data } from "../../stores/hub";
import { Switch, Field } from "../../components/ui";
import { desktop, native } from "../../lib/desktop";
import { schema } from "../../lib/model";
import { importGroups } from "../../lib/habits";
import { localSong } from "../../lib/sound";

const shared = z.object({
  format: z.literal("MakiHub-1"),
  at: z.iso.datetime(),
  tasks: schema.shape.tasks,
  liked: schema.shape.liked,
  playlists: schema.shape.playlists,
  habits: schema.shape.habits,
  habitGroups: schema.shape.habitGroups,
});
export function Preferences() {
  const p = useHub((s) => s.data.prefs);
  const [msg, set] = useState("");
  const keys = { task: "j", focus: "i", search: "k", ...p.keys };
  async function sync(send: boolean) {
    try {
      if (send) {
        const d = data();
        const copy = shared.parse({
          format: "MakiHub-1",
          at: new Date().toISOString(),
          tasks: d.tasks,
          habits: d.habits ?? [],
          habitGroups: d.habitGroups ?? [],
          liked: d.liked.filter((t) => !localSong(t.video)),
          playlists: d.playlists
            .map((l) => ({
              ...l,
              tracks: l.tracks.filter((t) => !localSong(t.video)),
            }))
            .filter((l) => l.list || l.tracks.length),
        });
        if (
          await native("export_backup", {
            data: JSON.stringify(copy),
            shared: true,
          })
        )
          notify("Shared copy saved");
      } else {
        const json = await native<string | null>("import_backup");
        if (!json) return;
        const incoming = shared.parse(JSON.parse(json));
        modal({
          kind: "confirm",
          title: "Merge this shared copy?",
          text:
            "From " +
            new Date(incoming.at).toLocaleString() +
            " · " +
            incoming.tasks.length +
            " tasks, " +
            incoming.playlists.length +
            " playlists. Matching items will use the incoming version. Other items are kept. Only merge trusted files.",
          label: "Merge",
          action: () => {
            const d = data();
            function merge<T extends { id: string }>(local: T[], other: T[]) {
              return [
                ...new Map([...local, ...other].map((x) => [x.id, x])).values(),
              ];
            }
            update({
              tasks: merge(
                d.tasks,
                incoming.tasks
                  .filter((t) => !d.archive?.some((a) => a.id === t.id))
                  .map((t) => ({
                    ...t,
                    projectId: d.projects.some((x) => x.id === t.projectId)
                      ? t.projectId
                      : undefined,
                  })),
              ),
              habits: merge(
                d.habits ?? [],
                (incoming.habits ?? []).map((h) =>
                  incoming.habitGroups
                    ? h
                    : {
                        ...h,
                        groupId:
                          h.groupId ??
                          d.habits?.find((local) => local.id === h.id)?.groupId,
                      },
                ),
              ),
              habitGroups: merge(
                d.habitGroups ?? [],
                importGroups(incoming.habits, incoming.habitGroups),
              ),
              liked: [
                ...new Map(
                  [...d.liked, ...incoming.liked].map((t) => [t.video, t]),
                ).values(),
              ],
              playlists: merge(
                d.playlists,
                incoming.playlists.map((l) => ({
                  ...l,
                  tracks: [
                    ...l.tracks,
                    ...(d.playlists
                      .find((x) => x.id === l.id)
                      ?.tracks.filter((t) => localSong(t.video)) ?? []),
                  ],
                })),
              ),
            });
            notify("Shared copy merged");
          },
        });
      }
    } catch {
      notify("Could not sync. Choose a valid MakiHub shared file.");
    }
  }
  return (
    <>
      <section className="card settings-card">
        <h2>
          <SlidersHorizontal />
          Daily dashboard
        </h2>
        <Switch
          label="Show Home overview"
          value={!p.hideBrief}
          onChange={(v) => prefs({ hideBrief: !v })}
        />
        <Switch
          label="Compact sidebar"
          value={!!p.compactNav}
          onChange={(compactNav) => prefs({ compactNav })}
        />
        <Switch
          label="Reduce motion"
          value={!!p.reduceMotion}
          onChange={(reduceMotion) => prefs({ reduceMotion })}
        />
        <Switch
          label="Gaming layout during detected games"
          value={!!p.autoGaming}
          onChange={(autoGaming) => prefs({ autoGaming })}
        />
        <h3>Daily targets in minutes</h3>
        <div className="goal-fields">
          {(["dailyFocus", "dailyMusic", "dailyPlay"] as const).map(
            (key, i) => (
              <Field key={key} label={["Focus", "Music", "Games"][i]}>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  defaultValue={p[key] ?? (i === 2 ? 90 : 60)}
                  onBlur={(e) => {
                    const n = Math.min(
                      1440,
                      Math.max(1, Math.round(Number(e.target.value))),
                    );
                    e.target.value = String(n);
                    prefs({ [key]: n });
                  }}
                />
              </Field>
            ),
          )}
        </div>
        <h3>In-app shortcuts · Ctrl + letter</h3>
        <div className="goal-fields">
          {(["task", "focus", "search"] as const).map((key, i) => (
            <Field key={key} label={["New task", "Focus", "Search"][i]}>
              <input
                value={keys[key].toUpperCase()}
                readOnly
                onKeyDown={(e) => {
                  if (!/^[a-z]$/i.test(e.key) || e.ctrlKey || e.altKey) return;
                  e.preventDefault();
                  const value = e.key.toLowerCase();
                  if (
                    "acvxzy".includes(value) ||
                    Object.entries(keys).some(
                      ([k, v]) => k !== key && v === value,
                    )
                  )
                    return set("Choose another letter.");
                  prefs({ keys: { ...keys, [key]: value } });
                  set("");
                }}
              />
            </Field>
          ))}
        </div>
        {msg && <p>{msg}</p>}
        <button
          className="secondary"
          onClick={() => {
            prefs({ keys: undefined });
            set("");
          }}
        >
          Reset shortcuts
        </button>
      </section>
      {desktop && (
        <section className="card settings-card">
          <h2>
            <ArrowLeftRight />
            Sync between PCs
          </h2>
          <p>
            Save to your private synced folder, then merge on the other PC.
            Includes task notes, habits, time groups, likes and online
            playlists. Files are readable JSON. Audio files, launch targets and
            credentials stay here.
          </p>
          <div className="row flex-wrap">
            <button className="secondary" onClick={() => sync(true)}>
              Save shared copy
            </button>
            <button className="secondary" onClick={() => sync(false)}>
              Merge shared copy
            </button>
          </div>
        </section>
      )}
    </>
  );
}
