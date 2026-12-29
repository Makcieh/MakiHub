import { useState } from "react";
import {
  ArrowUpRight,
  Settings2,
  BriefcaseBusiness,
  Check,
  ImagePlus,
  X,
  Copy,
  GitBranch,
  Plus,
  RefreshCw,
  Pin,
  Ellipsis,
  Trash2,
  Cloud,
  CalendarPlus,
  ListChecks,
} from "lucide-react";
import {
  Heading,
  Icon,
  Field,
  Dialog,
  Switch,
  Empty,
  Actions,
  SearchBox,
} from "../../components/ui";
import {
  data,
  useHub,
  modal,
  update,
  visit,
  check,
  notify,
  remove,
  go,
} from "../../stores/hub";
import { type Project, categories, web, projectSchema } from "../../lib/model";
import { native } from "../../lib/desktop";
import { ProjectLogo, ProjectShortcuts } from "./ProjectLogo";
export const addProject = () => modal({ kind: "project" });
export function ProjectDialog({ item }: { item?: Project }) {
  const [p, set] = useState<Project>(
    item ?? {
      id: crypto.randomUUID(),
      name: "",
      url: "",
      description: "",
      repo: "",
      pinned: true,
      category: "Production",
    },
  );
  const [error, fail] = useState("");
  function save() {
    const next = {
      ...p,
      checks:
        item?.url === p.url
          ? data().projects.find((v) => v.id === p.id)?.checks
          : undefined,
      name: p.name.trim(),
      repo: p.repo.trim(),
      logo: p.logo?.trim() || undefined,
      url: p.url.trim(),
    };
    if (!next.name || !web(next.url) || (next.repo && !web(next.repo)))
      return fail("Provide a name and valid HTTP or HTTPS links.");
    if (!projectSchema.shape.logo.safeParse(next.logo).success)
      return fail("Enter a valid logo URL or choose an image.");
    update({
      projects: item
        ? data().projects.map((x) => (x.id === item.id ? next : x))
        : [next, ...data().projects],
    });
    modal(null);
    notify(item ? "Project updated" : "Project added");
    check([next]);
  }
  return (
    <Dialog title={item ? "Edit project" : "Add project"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Project name">
          <input
            required
            autoFocus
            value={p.name}
            onChange={(e) => set({ ...p, name: e.target.value })}
          />
        </Field>
        <Field label="Live URL">
          <input
            required
            type="url"
            placeholder="https://example.pages.dev"
            value={p.url}
            onChange={(e) => set({ ...p, url: e.target.value })}
          />
        </Field>
        <Field label="Project logo (optional)">
          <span className="row">
            <input
              type={p.logo?.startsWith("data:") ? "text" : "url"}
              placeholder="Automatic from site, or paste an image URL"
              readOnly={p.logo?.startsWith("data:")}
              value={
                p.logo?.startsWith("data:")
                  ? "Local image selected"
                  : (p.logo ?? "")
              }
              onChange={(e) => set({ ...p, logo: e.target.value })}
            />
            <Icon
              label="Choose logo image"
              icon={ImagePlus}
              className="secondary"
              onClick={async () => {
                try {
                  const logo = await native<string | null>("pick_cover");
                  if (logo) set((current) => ({ ...current, logo }));
                } catch (e) {
                  fail(String(e));
                }
              }}
            />
            {p.logo && (
              <Icon
                label="Use automatic logo"
                icon={X}
                onClick={() => set({ ...p, logo: undefined })}
              />
            )}
          </span>
        </Field>
        <Field label="Repository URL (optional)">
          <input
            type="url"
            placeholder="https://github.com/…"
            value={p.repo}
            onChange={(e) => set({ ...p, repo: e.target.value })}
          />
        </Field>
        <Field label="Environment">
          <select
            value={p.category}
            onChange={(e) =>
              set({ ...p, category: e.target.value as Project["category"] })
            }
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <input
            value={p.description}
            onChange={(e) => set({ ...p, description: e.target.value })}
          />
        </Field>
        <Switch
          label="Pin to Home"
          value={p.pinned}
          onChange={(pinned) => set({ ...p, pinned })}
        />
        {error && <p className="error">{error}</p>}
        <Actions label={item ? "Save changes" : "Add project"}>
          {item && (
            <Icon
              className="danger mr-auto"
              label="Remove project"
              icon={Trash2}
              onClick={() => remove("projects", item)}
            />
          )}
        </Actions>
      </form>
    </Dialog>
  );
}
function ProjectCard({ project: p }: { project: Project }) {
  const status = useHub((s) => s.health[p.url]);
  const url = new URL(p.url);
  return (
    <article className="card project">
      <button
        className="row text-left w-full"
        onClick={() => visit(p.url)}
        title={p.url}
      >
        <span className="project-thumbnail">
          <ProjectLogo project={p} />
        </span>
        <span className="flex-1 min-w-0">
          <h3 className="truncate">{p.name}</h3>
          <small className="block truncate">{url.host}</small>
        </span>
        <ArrowUpRight size={18} />
      </button>
      <p>{p.description || p.url}</p>
      {p.deployment && <small>{p.deployment}</small>}
      <div className="row between">
        <span className="pill">{p.category}</span>
        <span
          className={
            "status " + (status ? (status.online ? "online" : "offline") : "")
          }
          title={status?.code ? "HTTP " + status.code : ""}
        >
          <i />
          {status
            ? (status.online ? "Online" : "Offline") +
              " · " +
              status.latency +
              " ms"
            : status === null
              ? "Checking…"
              : "Unchecked"}
        </span>
      </div>
      <button
        className="secondary w-full"
        onClick={() => modal({ kind: "workspace", projectId: p.id })}
      >
        <BriefcaseBusiness />
        Workspace
      </button>
      <div className="row project-tools">
        <Icon
          icon={CalendarPlus}
          label={"Schedule task for " + p.name}
          onClick={() => modal({ kind: "task", projectId: p.id })}
        />
        <Icon
          label="Pin to Home"
          icon={Pin}
          className={p.pinned ? "on" : ""}
          onClick={() =>
            update({
              projects: data().projects.map((x) =>
                x.id === p.id ? { ...x, pinned: !x.pinned } : x,
              ),
            })
          }
        />
        {p.repo && (
          <Icon
            label="Open repository"
            icon={GitBranch}
            onClick={() => visit(p.repo)}
          />
        )}
        <Icon
          label="Copy live URL"
          icon={Copy}
          onClick={() =>
            navigator.clipboard
              .writeText(p.url)
              .then(() => notify("URL copied"), notify)
          }
        />
        <Icon
          label="Refresh status"
          icon={RefreshCw}
          onClick={() => check([p])}
        />
        <Icon
          className="ml-auto"
          label="Edit project"
          icon={Ellipsis}
          onClick={() => modal({ kind: "project", item: p })}
        />
      </div>
    </article>
  );
}
export function Projects() {
  const projects = useHub((s) => s.data.projects);
  const [manage, setManage] = useState(false);
  const [query, search] = useState("");
  const [category, filter] = useState("");
  const [pinned, onlyPinned] = useState(false);
  const filtered = projects.filter(
    (p) =>
      (!category || category === p.category) &&
      (!pinned || p.pinned) &&
      [p.name, p.url, p.description].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <>
      <Heading title="Projects">
        <div className="row">
          {projects.length > 0 && (
            <>
              {manage && (
                <Icon
                  label="Refresh project status"
                  icon={RefreshCw}
                  onClick={() => check()}
                />
              )}
              <button
                className="secondary"
                aria-pressed={manage}
                onClick={() => setManage(!manage)}
              >
                {manage ? (
                  <>
                    <Check />
                    Done
                  </>
                ) : (
                  <>
                    <Settings2 />
                    Manage
                  </>
                )}
              </button>
            </>
          )}
          <button className="primary" onClick={addProject}>
            <Plus />
            Add project
          </button>
        </div>
      </Heading>
      {!!projects.length && (
        <div className="row project-filters">
          <SearchBox value={query} set={search} placeholder="Search projects" />
          <select
            aria-label="Filter by environment"
            value={category}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All environments</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            aria-pressed={pinned}
            className={"secondary" + (pinned ? " on" : "")}
            onClick={() => onlyPinned(!pinned)}
          >
            <Pin />
            Pinned
          </button>
          <button className="secondary task-jump" onClick={() => go("Tasks")}>
            <ListChecks />
            Tasks
          </button>
          <button
            className="secondary"
            onClick={() =>
              modal({
                kind: "task",
                projectId: filtered.length === 1 ? filtered[0].id : undefined,
              })
            }
          >
            <CalendarPlus />
            New task
          </button>
        </div>
      )}
      {projects.length ? (
        !filtered.length ? (
          <Empty icon={Cloud} title="No matching projects">
            <button
              className="secondary"
              onClick={() => {
                filter("");
                search("");
                onlyPinned(false);
              }}
            >
              Clear filters
            </button>
          </Empty>
        ) : !manage ? (
          <ProjectShortcuts projects={filtered} />
        ) : (
          <div className="projects">
            {filtered.map((p) => (
              <ProjectCard key={p.id + p.url} project={p} />
            ))}
          </div>
        )
      ) : (
        <Empty icon={Cloud} title="Connect your first project">
          <p>Add a live URL here or sync Cloudflare in Settings.</p>
          <button className="primary" onClick={addProject}>
            <Plus />
            Add project
          </button>
        </Empty>
      )}
    </>
  );
}
