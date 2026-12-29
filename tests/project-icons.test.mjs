import assert from "node:assert/strict";
import test from "node:test";
import { rankIcons, logoSources } from "../src/lib/projectIcons.ts";
import { defaults, mergeProjects, schema } from "../src/lib/model.ts";

test("prefer the large site icon, keep fallback order, and resolve paths against the final page", () => {
  const page = "https://portal.example/dashboard/index.html";
  const icons = rankIcons(
    [
      { rel: "shortcut icon", href: "/favicon.ico" },
      { rel: "icon", href: "/logo.svg" },
      { rel: "apple-touch-icon", href: "app.png?v=2" },
      { rel: "ICON", href: "large.png", sizes: "192x192" },
      { rel: "icon", href: "app.png?v=2" },
    ],
    page,
    "../assets/",
  );
  assert.deepEqual(logoSources(page, icons, "https://cdn.example/user.png"), [
    "https://cdn.example/user.png",
    "https://portal.example/assets/app.png?v=2",
    "https://portal.example/assets/large.png",
    "https://portal.example/logo.svg",
    "https://portal.example/favicon.ico",
  ]);
});
test("ignore non-icons and unsafe URLs", () => {
  const page = "https://example.org/path";
  const icons = rankIcons(
    [
      { rel: "stylesheet", href: "style.css" },
      { rel: "icon", href: "javascript:alert(1)" },
      { rel: "icon", href: "file:///C:/private.jpg" },
      { rel: "apple-touch-icon", href: "https://user:pass@example.org/logo" },
      { rel: "shortcut icon", href: " " },
    ],
    page,
  );
  assert.deepEqual(logoSources(page, icons), [
    "https://example.org/favicon.ico",
  ]);
});
test("older projects still load and custom logos survive backup and sync", () => {
  const old = {
    id: "one",
    name: "Example",
    url: "https://project.example/",
    category: "Tool",
    description: "",
    repo: "",
    pinned: true,
  };
  const saved = schema.parse({ ...defaults, projects: [old] });
  assert.deepEqual(saved.projects, [old]);
  const customized = { ...old, logo: "data:image/png;base64,AAAA" };
  const projects = mergeProjects(
    [customized],
    [{ name: "Example", url: old.url, sourceId: "xyz" }],
  );
  assert.equal(
    schema.parse(JSON.parse(JSON.stringify({ ...defaults, projects })))
      .projects[0].logo,
    customized.logo,
  );
  assert.equal(
    schema.safeParse({
      ...defaults,
      projects: [{ ...old, logo: "javascript:alert(1)" }],
    }).success,
    false,
  );
});
