import { createHash } from "node:crypto";
import {
  readFileSync,
  copyFileSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  mkdtempSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { arch, platform } from "node:process";
if (platform !== "win32" || arch !== "x64")
  throw Error("Use Windows x64 with x64 Node.js.");
const root = "src-tauri/target/release";
const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
if (version !== config.version)
  throw Error("App and package versions disagree.");
function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(command + " failed.");
}
mkdirSync("release", { recursive: true });
const out = mkdtempSync(resolve("release", "build-"));
const args = ["scripts/tauri.mjs", "build", "--ci"];
const thumb = process.env.MAKIHUB_SIGNING_THUMBPRINT;
if (thumb) {
  if (!/^[a-fA-F0-9]{40}$/.test(thumb))
    throw Error("Invalid signing certificate thumbprint.");
  const settings = join(out, "signing.local.json");
  writeFileSync(
    settings,
    JSON.stringify({
      bundle: {
        windows: {
          certificateThumbprint: thumb,
          digestAlgorithm: "sha256",
          timestampUrl: "http://timestamp.digicert.com",
          tsp: true,
        },
      },
    }),
  );
  args.push("--config", settings);
}
run(process.execPath, args);
const installer = "MakiHub_" + version + "_x64-setup.exe";
const zip = "MakiHub-Windows-x64.zip";
const folder = join(out, "MakiHub");
mkdirSync(folder);
copyFileSync(join(root, "bundle", "nsis", installer), join(out, installer));
copyFileSync(join(root, "makihub.exe"), join(folder, "MakiHub.exe"));
const loader = join(root, "WebView2Loader.dll");
if (existsSync(loader))
  copyFileSync(loader, join(folder, "WebView2Loader.dll"));
copyFileSync("LICENSE", join(folder, "LICENSE.txt"));
run(
  "powershell.exe",
  [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `
  $ErrorActionPreference = 'Stop'
  Set-Location -LiteralPath $env:PACKAGE_DIR
  if ($env:MAKIHUB_SIGNING_THUMBPRINT) {
    foreach ($file in @('MakiHub/MakiHub.exe', $env:SETUP_FILE)) {
      $sig = Get-AuthenticodeSignature -LiteralPath $file
      if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Thumbprint -ne $env:MAKIHUB_SIGNING_THUMBPRINT) {
        throw 'Failed to verify code signing'
      }
    }
  }
  Compress-Archive -LiteralPath MakiHub -DestinationPath MakiHub-Windows-x64.zip
`,
  ],
  { ...process.env, PACKAGE_DIR: out, SETUP_FILE: installer },
);
const files = [installer, zip];
const sums =
  files
    .map(
      (file) =>
        createHash("sha256")
          .update(readFileSync(join(out, file)))
          .digest("hex") +
        "  " +
        file,
    )
    .join("\n") + "\n";
writeFileSync(join(out, "SHA256SUMS.txt"), sums);
for (const file of [...files, "SHA256SUMS.txt"])
  copyFileSync(join(out, file), join("release", file));
console.log(thumb ? "Signatures verified." : "Unsigned build.");
console.log("Release files in release/. Staging folder:", out);
