import { existsSync, readdirSync } from "node:fs";
import { resolve, delimiter } from "node:path";
import { spawnSync } from "node:child_process";
const env = process.env;
if (existsSync(".tools/cargo/bin/cargo.exe")) {
  env.RUSTFLAGS = "-C link-self-contained=yes";
  env.CARGO_BUILD_JOBS ??= "2";
  if (existsSync(".tools/link-wrapper.exe"))
    env.RUSTC_WRAPPER = resolve(".tools/link-wrapper.exe");
  env.CARGO_HOME = resolve(".tools/cargo");
  env.RUSTUP_HOME = resolve(".tools/rustup");
  const linker = readdirSync(".tools").find((name) =>
    name.startsWith("llvm-mingw-"),
  );
  env.PATH = [
    resolve(".tools/cargo/bin"),
    ...(linker ? [resolve(".tools", linker, "bin")] : []),
    env.PATH,
  ].join(delimiter);
}
const result = spawnSync(
  process.execPath,
  ["node_modules/@tauri-apps/cli/tauri.js", ...process.argv.slice(2)],
  { stdio: "inherit", env },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
