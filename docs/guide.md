# MakiHub user guide

[Overview](../README.md) · [Windows releases](https://github.com/Makcieh/MakiHub/releases) · [Release notes](../CHANGELOG.md)

A Windows x64 desktop hub built with Tauri 2, Rust, React, TypeScript, Vite and Tailwind. Use the desktop build for local scanning, launching, backups, Cloudflare sync, and tray controls.

## What's new in 1.1

**Home** shows your next unfinished task and three daily progress bars. Select the task to choose a focus session. Expand the overview to see recent projects, upcoming project deadlines, music, scheduled games and seven days of activity. Bars show progress relative to the current targets. Listening time is estimated in 15-second intervals. Under **Settings → Daily dashboard**, change goals, hide the overview, collapse the sidebar, reduce motion or change the default Ctrl+K, Ctrl+J and Ctrl+I shortcuts.

**Music → Import audio** saves a local copy to this Windows profile's WebView storage. Choose MP3, WAV, FLAC, M4A, OGG or AAC files supported by your WebView runtime. MakiHub reads common MP3 and FLAC tags from the first 256 KiB of each import. Use *Artist - Album - Title.wav* or *Artist - Title.wav* for untagged files. Open **Library → Local** to play or remove a stored copy. Removing it also removes its entries in the queue, local playlists, favorites and history. Your original file is untouched. Keep your originals. Neither library backups nor the shared copy transfer audio or timed lyrics.

**Music** keeps the player, search and playback bar in view. Use the arrows below a list to change pages. Resizing the window changes how many rows fit. Pick **Classic**, **Vinyl**, **Poster** or **Cassette** above the player. The style also appears on Home and in the expanded player. The sliders beside **Now playing** open a five-band equalizer for local audio. Choose **Flat** to reset it.

**Discover** offers a Familiar mix from favorites and frequently played songs, and a Discovery mix from songs you haven’t played in this library. **Library** groups songs by artist or album and includes playlists, likes, local files and listening history.

Search for a track or artist across the queue, likes, local tracks, playlists and history. Select **Playlists** in search results to see matching lists. Drag queue rows or use the arrow controls. Edit saved playlists with the pencil. A linked YouTube playlist follows its source. Save the loaded queue as a separate playlist to edit its contents. In **Discover → Mixes**, On repeat ranks tracks in listening history, Fresh likes uses the latest 30 likes and Rediscover selects favorites outside the last 30 distinct songs. The Classic audio visualizer works with local playback. Click the microphone beside **Now playing** to open **Synced lyrics** and load an LRC file with minute and second tags.

**Tasks** accepts quick entries ending in today, tomorrow, daily, weekdays or every weekday name, followed by an optional time. Try *Review website every Monday at 9 AM*. Open Week to select a day and hour or drag an existing one-time task. Time blocks preserve duration and stay within a single day. Edit the series to change recurring dates. Open a task to set an end time, notes and a label or save a reusable template. The archive shows completion rates, saved focus sessions and tasks you can restore.

**Focus** starts from a task's play button or Ctrl+I. Select a task, duration and optional playlist. Linked folders can be opened in VS Code on request. Starting a session takes you to the Focus dashboard. Finish saves the elapsed time. Reset discards it. Quiet reminders stay in the bell inbox. Snoozing schedules another alert while MakiHub runs. The active timer lives in memory until you quit.

**Game details** open from the information icon or a right-click. Set a custom banner, mark a game in your library for the wishlist and set a goal or reminder limit in minutes. Limits never close games. Music can pause when a chosen game is detected and resume when it closes. Automatic Gaming layout is optional. Focus sessions have priority.

**Projects → Manage → Workspace** lets you set a deadline, checklist of milestones, bookmarks and a focus playlist. Use the Git and server check to inspect a trusted linked repository and a chosen local port on demand. The check looks for Git for Windows under Program Files and reports whether the loopback port accepts connections. Load history also queries recent public GitHub commits.

**Settings → Sync between PCs** supports manual sharing. Save a copy in a private folder you already sync between devices. On the other PC, merge that file. Matching IDs use the incoming tasks, habits, habit groups and online playlists. Each group includes its time window and check-in history. Existing local tracks stay on the receiving PC. Likes are combined. Archived tasks stay archived and removing an item on one PC does not delete it elsewhere. Back up before merging. The file is plain JSON and may include private notes, music metadata and custom covers. This feature does not create a cloud account or run a background sync service.

## First launch

The first time you open MakiHub, choose a name, a theme and a starting layout. Use defaults to leave your name blank. You can change the display name in Settings and switch layouts on Home. Existing profiles skip this screen.

Go to **Settings → About MakiHub** to see the installed version, check for stable releases, open the changelog or report a problem. Automatic checks are off by default. Enabling them sends a request to the public GitHub releases API when the app starts and every 24 hours. It sends no library or account data. Enable **Download verified updates automatically** to stage the latest stable Windows installer. MakiHub checks its SHA-256 digest against the [GitHub release asset](https://docs.github.com/en/rest/releases/assets) before saving and again before opening Setup. Choose **Install** to close the app and run Setup. A portable copy stays separate. Portable users can replace their folder from the ZIP in Releases.

## Run from source

From the project directory, use `npm ci` for a fresh checkout, then run either command.

```powershell
npm run tauri dev
npm run tauri build
```

The release executable is `src-tauri\target\release\makihub.exe`. With the portable GNU toolchain keep `WebView2Loader.dll` beside it. Windows also needs the WebView2 runtime.

The included Tauri script uses the workspace-local Rust toolchain when present in the ignored `.tools` folder. A fresh checkout can use standard Rust MSVC and Visual Studio C++ Build Tools with the Windows SDK, plus Node 22.13+ or 24. No project-specific environment variables are needed with MSVC.

## Dashboard and smart modes

On Home, the sliders next to the mode selector open **Customize dashboard**. Drag a widget by its grip, or move it with the arrows in Customize. Change its width, toggle it on or off, or reset the current mode. Each mode saves its own layout.

- **Default** combines the launcher, music, project icons, local clock, today's progress and notes.
- **Work** puts tasks, focus sessions and projects first. **Gaming** shows favorites and playtime. **Chill** gives the player more space. **Night** dims the interface. **Focus** shows the timer and agenda.
- The calendar beside the selector schedules modes by weekday and local start and end time. Overnight rules start on the selected weekday. The first matching rule wins. Choose a mode manually to override scheduling until you turn it on again.

**Settings → Personalization** controls the profile photo, greeting, zoom, glass transparency, photo-based accent, slideshow, video wallpaper and weather city. Select 2–12 photos for the slideshow. Local videos play muted and stay in this PC's WebView storage. Weather uses [Open-Meteo city search](https://open-meteo.com/en/docs/geocoding-api) and [current weather](https://open-meteo.com/en/docs) after you select a city. Use **Sidebar order** to rearrange the five main destinations.

## Activity, music and productivity

- In **Games**, edit a game to set a collection and backlog stage. **Pick for me** suggests a game from the filtered list. **Statistics** counts detected game sessions observed while MakiHub runs, including in the tray. It splits sessions at local midnight and skips long observation gaps. The heatmap covers 20 weeks. Totals are estimates and exclude time before tracking began.
- **Tasks** includes a daily board, a selectable focus timer with 5-minute breaks, habit streaks, priorities and subtasks. Drag cards between columns or choose their status. The calendar includes game schedules alongside personal and project work. Windows reminders for timed tasks, game plans and the focus timer are optional under **Settings → Desktop controls**.
- **Music → Library → History** shows the last 5,000 starts and ranks songs within that history. Use the folder icon in Playlists to assign a folder. Clear the folder field to ungroup a playlist. With a song queued, **Float** turns the window into an always-on-top player. Use Escape or the expand icon to return. Enable global shortcuts in Desktop controls for Ctrl+Alt+Space and Ctrl+Alt+Left or Right.

## Project workspace

Go to **Projects → Manage → Workspace** for project notes, linked tasks and the last 288 availability samples. Checks run while MakiHub is open. Use **Load history** on a linked public GitHub repository for [Actions runs](https://docs.github.com/en/rest/actions/workflow-runs) and [deployments](https://docs.github.com/en/rest/deployments/deployments), or on a synced Cloudflare Pages project for [deployment history](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/list/).

Link a local folder to open it in Explorer or VS Code. Folder links stay on this PC. Run **npm run dev** or **npm start** only for a trusted project. The launcher uses Node.js in Program Files, opens a console for the script and leaves it under your control. Press Ctrl+C in that console to stop it.

## Windows startup

Open **Settings → Startup** to launch MakiHub when you sign in to Windows. This switch manages plain shortcuts pointing to the current executable in your Windows Startup folder. It recognizes existing shortcuts, including ones created in Explorer. If you move the app, turn the switch off before moving it and back on from the new location. Keep the drive available at sign-in.

Choose **Home**, **Games**, **Music**, **Projects** or **Tasks** as the opening page. **Start minimized to the system tray** applies to both sign-in and manual launches. Click the tray icon or open MakiHub again to reveal the running window. Backups include the opening page and tray preference. The sign-in shortcut stays local to this Windows account.

Minimizing MakiHub or hiding it in the tray stops the window from drawing and asks WebView2 to use less memory. Playback, reminders and game tracking stay active. Restoring the window returns WebView2 to normal operation. Memory use varies with the pages, games and media you open.

## Quick Apps

Select **Apps** above Settings in the sidebar or press **Ctrl+7** in MakiHub. Click an app to open it, or type part of its name, use the arrow keys to choose a match and press **Enter**. Press **Esc** to close the panel. Your current page stays open.

Use the pin beside an app to keep it at the top. To remove a pin, hover over the tile or focus it with the keyboard and choose **Unpin**. **Browse** pins a local Windows executable (`.exe`) or shortcut (`.lnk`). You can also find your pinned apps in the **Ctrl+K** command palette. Launching from Quick Apps leaves game statistics and music settings alone.

On **Home**, your pins appear under Search in the same order as Quick Apps. Click an icon to launch it, hover to see its name, or use the arrows to see more pins. Right-click any icon or press **Ctrl+7** to manage the list. The row disappears when you unpin the last app.

For supported Microsoft Store apps, MakiHub looks for a transparent logo in the installed app package. This lets the logo fill the same space as adjacent icons without a colored tile. If the app has no matching logo, MakiHub uses the standard Windows icon. Existing pins update automatically when you restart MakiHub.

The first time you open the panel, MakiHub reads supported apps from the Windows Start menu. Select **Refresh apps** after installing or removing software. Only pins are saved in your library. If a program moves, unpin the old entry and browse to the new location.

## Automatic game library

MakiHub scans in the background at startup. Open **Games** to see all detected titles. Use **Rescan games** after installing or removing a game, connecting a drive, or repairing a shortcut. Use **Ctrl+K** to find a game from any page.

Select **Pin to Home** on a game to add its icon under the Home greeting. Select the pin again to remove it. Game pins stay on the left in every layout, with app pins on the right. Each group has its own arrows when the icons need more space. Hover to see the game name, click to launch or right-click to open details. A green dot marks a running game. Clicking it opens the stop confirmation or the activity list for multiple sessions.

The Games widget shows up to three other games. When only pinned games are available, the empty widget disappears and your saved layout stays intact.

- Steam uses the registered client's library folders and installed app manifests, including libraries on other drives. It checks the install directory and reads available cover images from the local Steam cache.
- Epic uses installed application manifests and checks for the launch executable.
- Registered Minecraft and select Store/Xbox games use Windows App IDs. Google Play Games uses registered game links. Selected Start menu shortcuts, including Riot titles, keep the launcher's original arguments.
- Detection is conservative. Portable games, unsupported launchers and some Store apps may need **Add game**. The scanner checks installation records without starting a game. Licenses, sign-in, game integrity, updates and launcher availability can still affect launch.
- Edit a detected game to customize its name or cover. Removing it hides it from future scans. **Restore hidden** brings back hidden titles. Entries on disconnected drives retain their history for when they return. Manual entries take priority when a launch target matches.

## Icons for manually added games and apps

Use **Games → Add game → Browse** to select an EXE or Windows shortcut. Leave Cover art blank to use Windows artwork. The preview updates when you choose a different target. A shortcut keeps its own icon and launch arguments. When no custom shortcut icon is available, MakiHub reads the target EXE’s icon. Manually selected Windows apps can also use their registered app icon. The reset arrow clears a custom cover.

MakiHub loads detected covers and icons as you browse. A rescan refreshes the artwork. Windows icons share a limited cache across Games and Quick Apps. Automatic artwork stays out of backups. Executable and shortcut icons come from local files only. If an image cannot be read, MakiHub falls back to available scanner artwork or the gamepad symbol.

## See which games are playing

When a recognized game is open, the title bar shows **Now playing** with its cover, name and elapsed time. Click it to see all running games. The newest game is shown first. Time is measured from the start of the game process, including pauses and menus. The indicator clears when no matching windows remain. Cards on Home and Games have a green **Playing** indicator. Games with multiple matching windows appear in the list with Stop unavailable until only one window remains.

## Stop a running game

Open **Home** or **Games**. When MakiHub identifies one game window, its card shows a red **Stop** button. Save your progress, select the card, check the executable name and confirm **Stop game**. Check the game itself for save or exit prompts. MakiHub sends a normal Windows close request and never force-quits the process. The card returns to Play after the window disappears.

The app checks visible windows every three seconds while open and refreshes when you return. It uses the installation folder for detected Steam and Epic games, the executable for directly added games and supported shortcuts, and the application ID for supported Windows games. Shared launchers, emulator sessions, elevated games and games with multiple windows may need to be closed in-game. MakiHub only keeps running status in memory.

## Focus and play schedule

Open **Games → Focus → Choose games** to build a shortlist, or toggle the target beside a game's platform. Focus is separate from favorites and pins. It never moves games on disk.

Use the calendar on a game or **Games → Schedule → Schedule game**. Select **Every week** for one or more recurring weekdays, or **Once** for a specific date. The time is optional. Each game can have one plan. The weekly view uses local calendar dates starting on Monday. **All plans** includes past one-time dates for editing or removal. Games due today appear on Home with one-click launch. Scheduling is a visual plan only, with no automatic launches or notifications.

**Rescan games** rechecks supported launcher records. The Games tab shows the last successful scan and number detected. Hidden games and manually added entries can make the visible count different. If a game becomes unavailable its history, Focus membership and schedule stay saved for when it returns.

## Home music player

Play or queue a song in Music to see the player on Home. The artwork colors the background. Click the image to return to Music or use the expand icon for a larger player. The moving bars indicate playback and respect reduced motion.

- Drag the timeline to seek. Hover over the speaker or tab to it to adjust the volume. Click the speaker to mute.
- The heart saves a favorite locally under **Music → Library → Liked**.
- Click **Up next** to play the previewed track immediately. The list icon opens **Quick queue** for reordering, removing and choosing tracks. **Play next** overrides shuffle and repeat for one transition.
- The moon sets a sleep timer for 5, 15, 30, 45 or 60 minutes. It pauses playback across pages. Click the moon again to change or cancel it. Quitting MakiHub clears the timer.

## Everyday tools

- **Home → This week** shows completed tasks, focus time and the next seven days of tasks, games and deadlines. Edit your weekly task goal there. In the clock, expand **7-day forecast** for temperatures and rain chances. The latest forecast for one location stays on this PC for offline use for up to 24 hours.
- **Tasks** flags scheduling overlaps without blocking you. A timed task without an end counts as 30 minutes. Game plans default to 60 minutes and allow custom lengths. Recurring plans preview four weeks. Check the selected day in Agenda for later conflicts.
- **Games → Statistics** shows your streak and monthly total. An optional all-games daily limit gives a reminder and leaves games running.
- **Music** keeps the latest 12 successful YouTube searches locally. Star artists or save searches. Use **Search history & favorites** to revisit them or clear recent searches. **Remove duplicates** keeps the playing copy. Undo a removal from the toast. When saving the queue, check **Save in Queues** to recall it at the same track from Playlists.
- **Projects → Workspace** offers **Check Git status** for trusted linked folders with Git for Windows. It displays the branch and up to 30 changed paths. Deployment alerts are opt-in for GitHub or Cloudflare Pages. The first check establishes a baseline for the session. Later checks run every 15 minutes.
- **Settings → Personalization → Dynamic theme** follows the time of day or the playing track. Time mode uses up to four slideshow images, starting with night. Music mode uses the cover and a track-specific palette.
- **Settings → Local backup** can keep five recovery points in the app data folder under `recovery`. Set daily or weekly backups. They run while the app is open and catch up on startup. Restoring replaces the current library. Local audio and video files need separate backups.

## YouTube library

In **Music**, type a song or artist to filter your library. Press **Enter** or choose **Search YouTube** to search beyond your playlists with the connected account. Select a title to play it immediately and keep the rest of your queue, or use **Play next**, **Add to queue** or **Like**. These actions update MakiHub locally. **Library results** returns to the local matches without clearing your query.

Search requests and **Show more results** use your Google project's [YouTube Data API search quota](https://developers.google.com/youtube/v3/docs/search/list). Search results stay in memory until dismissed. If sign-in or the API is unavailable, use **Search on YouTube** in the results panel and paste a link through **Add music**.

In **Music → YouTube**, choose **How to get a Google client file** and follow the links to set up a personal [Google Cloud project](https://console.cloud.google.com/projectcreate). Select that project in each step.

1. Enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
2. In [Google Auth Platform](https://console.cloud.google.com/auth/branding), set the name to MakiHub, supply your support and contact email, and choose External for a personal account. In [Audience](https://console.cloud.google.com/auth/audience) add your YouTube account as a test user. Use the YouTube read-only scope in Data Access.
3. In [Clients](https://console.cloud.google.com/auth/clients), create a Desktop app OAuth client and download its JSON. Keep the file private. Select **Choose client JSON & sign in** in MakiHub and approve read-only YouTube access in your browser. Testing projects can require periodic sign-in.
4. The YouTube tab automatically checks your owned playlists the first time it opens per app session. Refresh to check again. It includes any title containing “music” (case-insensitive), plus any playlist with at least one accessible video classified by YouTube under Music. A mixed playlist plays in full. Videos that YouTube does not expose cannot be checked. Other people's playlists saved to your library still work by URL through **Add music**.

MakiHub uses the system browser, PKCE and a temporary loopback callback. The OAuth client and refresh token are encrypted for the Windows user in `youtube.bin`, outside the library and backups. Synced listings stay in memory. Loading a playlist into the queue saves the track metadata in your regular library and backups. Disconnect removes the local credentials and requests revocation from Google. The queue and locally saved lists are preserved. Review [Google account connections](https://myaccount.google.com/connections) to manage access. The embedded player has a separate sign-in context. Use the arrow beside a playlist to open it in YouTube Music when embedding is restricted.

## Tasks and project schedules

Open **Tasks** with **Ctrl+6**. Choose a date and select **New task**. Leave the project set to Personal or choose a project. Schedule it once, daily or on selected weekdays starting on the date you choose. Times use the PC's local clock. Timed tasks show an in-app reminder while MakiHub is running. The reminder is visible in MakiHub and does not wake the PC.

The calendar marks planned and completed days. Checking off a repeating task completes only the selected date. Today's agenda includes overdue one-time tasks. **All tasks** lists each task once, including future plans. Edit or delete a repeating schedule with the pencil. Removing a linked project keeps the task under Personal. Pending tasks appear beside the date on Home.

Use search, the environment filter and **Pinned** to narrow the Projects grid. **Manage** shows a calendar button for each project. **New task** also preselects the project when just one result is visible. Click a project logo on a task to launch that site.

## Daily habits

To open this tab directly when MakiHub is closed, launch `MakiHub.exe --habits`. This applies to that launch only and leaves the usual startup page and tray preference unchanged.

![Custom habit groups with one check-in per group, a 12-day streak for Before work and seven days of progress](images/habits.png)

1. Open **Tasks → Habits → New group**. Give the group a name, such as **Before work**. You can list habits one per line or add them later.
2. Optionally turn on **Set a time window** and choose hours, such as 4–6 AM. A **Now** badge highlights the group during those hours. You can check in at any time.
3. Select **Create group**. Once you finish the routine, select **Check in** on Tasks or the Home **Habits** widget. One click completes the entire group. Select **Done today** to undo it before local midnight.

The flame counts consecutive days for each group. **Top streak** highlights your longest active run. Yesterday's streak stays active until the end of today. A new day starts at local midnight, even for groups whose hours span midnight. Hover over a bar in **Last 7 days** to see how many groups you completed that day.

Use the pencil to rename a group or change its hours. Drag a habit to another group or edit its **Group** with the pencil. These changes keep each group's past check-ins. Removing a group deletes its streak and moves its habits to **Ungrouped habits**.

When upgrading from individual check-ins, a group gets credit for past days when all its habits were complete. Unused preset groups disappear. To bring older ungrouped habits into a new routine, choose **Include ungrouped habits** when creating the group.

## Personalize the launcher

Go to **Settings → Appearance** to select Classic, Lagoon, Dusk or Daylight. Each preset sets an accent that you can then change independently. **Background image** accepts local JPG, PNG and WebP files up to 25 MB. Adjust visibility and blur, or use the trash icon to remove the wallpaper. MakiHub saves a resized copy in the local library and exported backups. The original file stays unchanged.

## Ambient Mode

Open **Settings → Appearance → Ambient Mode** and choose **Preview**, or press **Ctrl + Shift + A** in MakiHub. Click anywhere or press a key to return to the same page. Moving the pointer leaves the wallpaper visible. The first click dismisses the screen without activating the control underneath.

Choose **Return animation** to preview how the Hub reappears. The default is **Fade**. Try **Slide up**, **Zoom**, **Edges**, **Cascade**, **Wipe** or **Bounce**, or select **None** for an instant return. **Replay** repeats the preview. Choose **Apply** to save your choice or **Cancel** to keep your previous setting. If you enable reduced motion in MakiHub or Windows, the Hub returns instantly and remembers your choice.

Turn on **Start automatically** to show the wallpaper after 30 seconds or 1, 2, 5, 10 or 15 minutes without input in MakiHub. The default delay is two minutes. The timer waits while you edit text, use a dialog, watch YouTube in Music, or use the floating player. This setting applies only to the MakiHub window. It does not lock Windows.

| Style | What you see |
| --- | --- |
| Pure | Your wallpaper alone |
| Minimal | A clock, date and small song details during playback |
| Music | Large album art, title and artist for the current track |
| Productivity | Your next unfinished task and any active focus or break countdown |
| Cinematic | A slow zoom that respects reduced motion |

Choose a style first, then adjust brightness and the clock, music or weather switches. Pure always hides all text. Weather uses your city under **Personalization**. To rotate photos or play a muted video, use **Personalization → Moving backgrounds**. Ambient Mode uses the selected wallpaper even when a dynamic theme changes your normal background. Playback and focus sessions continue.

## Project shortcuts

On Home, pinned projects appear as icons. Projects shows the full icon grid. Click a logo to open its live URL in your default browser, hover to see the name, or right-click to edit. Choose **Manage** to see project details, status, pin controls, copy links, or open repositories. **Done** returns to the icon grid.

MakiHub reads icon links during the existing site status check. It tries the site's larger app icons first, then its favicon, then initials. Edit a project to use a local image or an image URL instead. Clear the override to return to automatic discovery.

## Local data

Settings and libraries are in `%APPDATA%\dev.maki.hub\library.json`. Backups include custom covers, manual targets, launch arguments and preferences. Import only trusted backups. Automatic artwork is reread on each scan from Steam, Windows app packages, or the icon files registered by supported Start menu shortcuts. A working custom cover takes priority. If it fails to load, MakiHub falls back to local artwork. The optional Cloudflare token is protected with Windows DPAPI in a separate file and excluded from exports.

## Checks

`cargo test --manifest-path src-tauri/Cargo.toml --release` includes game window matching tests. On an interactive Windows desktop, add `close_disposable_window -- --ignored` to test closing a temporary window in a separate test process.

`npm test` runs the library and discovery tests. `npm run build` checks TypeScript and builds the frontend. The browser preview from `npm run dev` has no access to installed games or other native features.
