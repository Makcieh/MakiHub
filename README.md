<div align="center">

<img src="src-tauri/icons/icon.png" width="82" alt="MakiHub logo">

# MakiHub

**A Windows dashboard that changes with your day.**

Launch a game, queue a playlist, or pick up a project where you left off.

[![Windows x64](https://img.shields.io/badge/Windows-x64-77B9FF?style=flat-square)](https://github.com/Makcieh/MakiHub/releases)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-62D6AE?style=flat-square)](https://tauri.app/)
[![MIT](https://img.shields.io/badge/license-MIT-A58AFF?style=flat-square)](LICENSE)

[**Windows releases**](https://github.com/Makcieh/MakiHub/releases) · [User guide](docs/guide.md) · [What's new](CHANGELOG.md) · [Build from source](#build-from-source)

</div>

![MakiHub Home with next task, daily progress, game launcher and music player](docs/images/dashboard.png)

## New in 1.1 · Public beta

Start a focus session from Home, drag a task into your week or bring your own music. **Ctrl + J** adds a task and **Ctrl + I** opens Focus. Try typing `Review website every Monday at 9 AM` in Tasks.

<table>
<tr><td width="50%"><img src="docs/images/music.png" alt="Local music and a draggable queue"></td><td width="50%"><img src="docs/images/week.png" alt="Weekly task planner with time blocks"></td></tr>
<tr><td align="center"><b>Local playback and library search</b></td><td align="center"><b>Drag tasks between days and hours</b></td></tr>
</table>

[Explore the new controls, storage and sync options](docs/guide.md#whats-new-in-11)

## One Monday in MakiHub

**9 AM · Work** → Open a project from its logo, check the last deployment and start a focus session for the next task.

**6 PM · Gaming** → See the game you scheduled for Monday, launch it from Home and check this week's playtime.

**10 PM · Chill** → Float the music player above another window, queue a track and set a sleep timer.

Set the hours with the calendar beside the Home mode selector. Each of the six modes remembers its own layout. Prefer to switch by hand? Pick a mode whenever you like.

## Get started

MakiHub runs on **Windows 10 or 11 x64** with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). No MakiHub account is required.

1. Open [GitHub Releases](https://github.com/Makcieh/MakiHub/releases). Choose an asset below. If a release has no packaged assets yet, [build from source](#build-from-source).
2. Start MakiHub. Choose a name, theme and starting layout, or select **Use defaults**.
3. Let the first scan finish. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> to search from anywhere in the app.

| Choose | What to do |
| --- | --- |
| **Installer** · `MakiHub_…_x64-setup.exe` | Run setup for your Windows account. It adds a Start menu shortcut, offers a desktop shortcut and can fetch WebView2 if needed. |
| **Portable** · `MakiHub-Windows-x64.zip` | Extract the entire folder and run `MakiHub.exe`. Keep any included DLL beside it. Settings still live in your Windows profile. |
| **Checksums** · `SHA256SUMS.txt` | Compare the asset's SHA-256 value with `Get-FileHash .\MakiHub-Windows-x64.zip` in PowerShell. |

> The Windows beta builds are unsigned. Windows may display a publisher warning. Check the download source before running any executable. GitHub's **Source code** archives contain the project files.

## Explore the dashboard

| Area | What you can do |
| --- | --- |
| **Home** | Rearrange widgets, pin shortcuts and choose a theme, wallpaper, slideshow or muted video. |
| **Games** | Scan Steam, Epic and supported Windows launchers. Add an EXE or shortcut, organize collections, track sessions and send a normal close request to a recognized game. |
| **Music** | Search YouTube by song or artist, import local audio, load your own LRC files, paste YouTube links, customize playlists and use the floating player. |
| **Projects** | Open a site, repository, Explorer or VS Code. Keep notes, tasks, uptime samples and deployment history together. |
| **Tasks** | Share a calendar with your gaming plans. Drag tasks across a daily board, repeat them on selected days and track habits. |

<table>
<tr><td width="50%"><img src="docs/images/workspace.png" alt="A project workspace with local folder controls, notes and uptime history"></td><td width="50%"><img src="docs/images/board.png" alt="Daily task board with To do, In progress and Done columns"></td></tr>
<tr><td align="center"><b>Project workspace</b></td><td align="center"><b>Daily board</b></td></tr>
</table>

<details>
<summary><b>See the calendar and keyboard shortcuts</b></summary>

![Daily agenda with project tasks, overdue items and recurring plans](docs/images/agenda.png)

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Search |
| `Ctrl + 1 / 2 / 3` | Home / Games / Music |
| `Ctrl + 4 / 5 / 6` | Projects / Settings / Tasks |
| `Ctrl + Alt + Space` | Play or pause with global shortcuts enabled |
| `Ctrl + Alt + ← / →` | Previous or next track with global shortcuts enabled |
| `Esc` | Leave the floating player |

Screenshots use example data. New profiles start with an empty library and scan the current PC.

</details>

## Accounts and privacy

Your library lives in `%APPDATA%\dev.maki.hub`. Export it through **Settings → Local backup**. Keep backups private. They can include file paths, launch arguments, notes, images and listening history.

- **YouTube** works with public links. To search YouTube in MakiHub or sync owned music playlists, [set up a personal Google Desktop OAuth client](docs/guide.md#youtube-library). Some videos restrict embedded playback.
- **Cloudflare** sync uses your own read-only token. Windows protects the saved token and Google sign-in details separately from library backups.
- **Network access** depends on what you use. Saved sites receive status checks while MakiHub runs. Weather, remote images, YouTube, GitHub and Cloudflare contact their respective services.
- **Updates** are optional. Enable checks in **Settings → About MakiHub** to check GitHub at startup and daily. You decide when to download and install a stable release.

## Troubleshooting

| If you see… | Try this |
| --- | --- |
| A missing game | Connect its drive, select **Rescan games**, then use **Add game** for unsupported launchers. |
| A missing cover | Edit the game, clear its custom cover and browse to its EXE or shortcut. |
| No window after launch | Click the tray icon. To exit completely, right-click it and choose **Quit MakiHub**. |
| A blank portable window | Check WebView2 and extract the whole ZIP again. |
| An unavailable YouTube video | Open the link in YouTube Music or try a video that allows embedding. |

## Build from source

Install Git, Node.js 24, [Rust with the MSVC toolchain](https://rustup.rs/), Visual Studio C++ Build Tools, the Windows SDK and WebView2. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
git clone https://github.com/Makcieh/MakiHub.git
cd MakiHub
npm ci
npm run tauri dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Run the TypeScript logic tests |
| `npm run build` | Type-check and build the React frontend |
| `npm run test:ui` | Exercise first-run setup and update checks in isolated Edge profiles after a frontend build |
| `npm run release` | Build the Windows app, installer, portable ZIP and checksums |
| `cargo test --locked --release --manifest-path src-tauri/Cargo.toml` | Run native tests after building the frontend |

Built with Tauri 2, Rust, React, TypeScript, Vite and Tailwind CSS. See [packaging and release checks](docs/releasing.md) for signing and Windows verification.

## Help shape MakiHub

[Report a bug](https://github.com/Makcieh/MakiHub/issues/new?template=bug.yml) · [Suggest a feature](https://github.com/Makcieh/MakiHub/issues/new?template=idea.yml) · [Read the guide](docs/guide.md)

For a code change, describe the behavior, include a regression test where practical and attach a screenshot with sample data for UI changes. Keep credentials and personal libraries out of issues and pull requests.

Released under the [MIT license](LICENSE).
