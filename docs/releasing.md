# Packaging MakiHub for Windows

The installer and portable build share the same library and single-instance lock. Quit MakiHub from the tray before replacing an existing installation. If switching paths, turn off Windows startup in the old location and enable it in the new one.

## Build

1. Keep the version aligned across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`. Record changes in [the changelog](../CHANGELOG.md).
2. On Windows x64, run `npm ci`, `npm test`, `npm run release` and `npm run test:ui`. Tauri may download NSIS tools on the first build.
3. Run `cargo test --locked --release --manifest-path src-tauri/Cargo.toml`. The [Windows workflow](../.github/workflows/windows.yml) also builds on a fresh runner, verifies checksums, compares the installed and portable executable, and checks that the installed app opens a responsive window on a second runner.

## Optional signing

To produce a signed build, install your Windows code-signing certificate with its private key in the signing account's certificate store and install the Windows SDK signing tools. Supply its thumbprint for this build. Keep the private key outside the repository.

```powershell
$env:MAKIHUB_SIGNING_THUMBPRINT = Read-Host "Certificate thumbprint"
npm run release
```

The script asks Tauri to sign using SHA-256 and a timestamp, then checks both Authenticode signatures against the supplied thumbprint. Without it, the script produces unsigned files. See [Tauri's signing guide](https://v2.tauri.app/distribute/sign/windows/).

## Verify and publish

- On a fresh Windows profile, try both packages separately. Confirm the optional desktop shortcut, Start menu launch, first-run choices, automatic scan, tray, restart, uninstall and an existing-library upgrade. Check display scaling and the floating player.
- Verify the release assets contain no personal library, client JSON, tokens or test fixtures. The ZIP includes the license and any required WebView2 loader.
- Attach only `MakiHub_<version>_x64-setup.exe`, `MakiHub-Windows-x64.zip` and `SHA256SUMS.txt` from `release/` to a GitHub release. The build and CI workflow do not publish anything.
- Use a GitHub prerelease for beta testing. The in-app update check queries the [latest stable release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) and accepts numeric tags such as `v1.0.0`. For forks, change repository links in `src/lib/releases.ts`, its test and the README before distributing.
