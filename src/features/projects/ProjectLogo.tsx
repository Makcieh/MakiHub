import { useState } from "react";
import type { Project } from "../../lib/model";
import { logoSources } from "../../lib/projectIcons";
import { modal, useHub, visit } from "../../stores/hub";

function ImageWithFallback({
  sources,
  name,
}: {
  sources: string[];
  name: string;
}) {
  const [index, setIndex] = useState(0);
  const src = sources[index];
  if (!src) {
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("");
    return (
      <span aria-hidden="true" className="project-initials">
        {initials.toUpperCase()}
      </span>
    );
  }
  return (
    <img
      key={src}
      alt=""
      draggable={false}
      referrerPolicy="no-referrer"
      src={src}
      onError={() => setIndex(index + 1)}
    />
  );
}

export function ProjectLogo({ project }: { project: Project }) {
  const icons = useHub((state) => state.projectIcons[project.url]);
  const sources = logoSources(project.url, icons ?? [], project.logo);
  return (
    <ImageWithFallback
      key={sources.join("\n")}
      sources={sources}
      name={project.name}
    />
  );
}

export function ProjectShortcuts({ projects }: { projects: Project[] }) {
  return (
    <div className="project-shortcuts">
      {projects.map((p) => (
        <button
          key={p.id}
          className="project-shortcut"
          title={p.name}
          aria-label={"Open " + p.name}
          onClick={() => visit(p.url)}
          onContextMenu={(e) => {
            e.preventDefault();
            modal({ kind: "project", item: p });
          }}
        >
          <ProjectLogo project={p} />
        </button>
      ))}
    </div>
  );
}
