// Use Rust's bundled LLD for larger Windows GNU binaries in the portable toolchain.
use std::{env,process::{Command, exit}};
fn main() {
 let mut args = env::args_os().skip(1);
 let mut cmd = Command::new(args.next().unwrap());
 cmd.args(args);
 let pkg = env::var("CARGO_PKG_NAME").unwrap_or_default();
 if pkg.starts_with("tauri") || pkg == "makihub" {
     cmd.args(["-C", "linker=rust-lld", "-C", "linker-flavor=ld.lld"]);
 }
 exit(cmd.status().expect("cannot run rustc").code().unwrap_or(1));
}