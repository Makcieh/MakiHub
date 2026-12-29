export const repository = "https://github.com/Makcieh/MakiHub";
export const releases = repository + "/releases";
const endpoint = "https://api.github.com/repos/Makcieh/MakiHub/releases/latest";

function parseVersion(tag: string) {
  const match = /^v?(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.exec(
    tag,
  );
  if (!match)
    throw Error("Unrecognized release version. See GitHub for details.");
  return match.slice(1).map(Number);
}

export function newerRelease(installed: string, tag: string) {
  const current = parseVersion(installed);
  const next = parseVersion(tag);
  for (let i = 0; i < 3; i++) {
    if (current[i] !== next[i]) return next[i] > current[i];
  }
  return false;
}

// The response supplies a version only. Downloads always go through our fixed GitHub URL.
export async function checkRelease(installed: string, request = fetch) {
  const response = await request(endpoint, {
    signal: AbortSignal.timeout(10000),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  });
  if (response.status === 404) return "No public stable release found.";
  if (!response.ok)
    throw Error("GitHub is unavailable. Please try again later.");
  const release = await response.json();
  if (
    typeof release?.tag_name !== "string" ||
    release.draft ||
    release.prerelease
  )
    throw Error("No stable version could be verified.");
  if (!newerRelease(installed, release.tag_name)) return "You're up to date.";
  return "MakiHub v" + release.tag_name.replace(/^v/, "") + " is available.";
}
