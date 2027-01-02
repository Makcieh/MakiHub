# Changelog

## Unreleased

- **[Habits](docs/guide.md#daily-habits)** lets you name your own groups, set optional hours and check in once per group from Tasks or Home. Each group has a streak, and the weekly chart counts completed groups. Use `MakiHub.exe --habits` to open the tab directly.
- **Habit history** carries over days when every habit in an older group was complete. Renaming a group or moving a habit preserves the group's check-ins. Shared copies include groups and their history.
- **[Quick Apps](docs/guide.md#quick-apps)** and Home now prefer transparent logos supplied by Microsoft Store apps. This fixes the yellow tile and undersized Facebook logo on affected Windows installations.

## MakiHub 1.1.0 · Public Beta 1

**Start with Home.** Select a task to focus, expand the overview for your last seven days, or open the bell to snooze a reminder. Adjust daily goals and shortcuts in Settings.

- **Music** adds audio imports, drag-and-drop queues, searchable tracks and playlists, automatic mixes, a local audio visualizer, LRC lyrics and a larger immersive player.
- **Tasks** adds quick entry, an upcoming list, a weekly time grid, a full board, templates, notes and a recoverable archive. Try `Review website every Monday at 9 AM`.
- **Focus** connects a task, optional playlist and linked project folder with a 25, 45, 60 or 90 minute session.
- **Games and projects** gain game banners, playtime reminders, music automation, project milestones, bookmarks, Git status, commit history and local development port checks.
- **Settings** includes compact navigation, reduced motion and manual cross-PC sharing through a private synced folder.

### Windows x64 downloads

Choose **MakiHub_1.1.0_x64-setup.exe** for installation or extract **MakiHub-Windows-x64.zip** and launch MakiHub.exe from the extracted folder. The ZIP requires WebView2. SHA256SUMS.txt covers both downloads.

**Before upgrading**, export a backup and choose Quit MakiHub in the system tray. This beta is unsigned. Windows may show a publisher warning. Local audio and lyrics stay on the importing PC. Keep your originals. Playtime limits are reminders. Automatic update checks only show stable releases.

[User guide](https://github.com/Makcieh/MakiHub/blob/v1.1.0-beta.1/docs/guide.md) · [Report a bug](https://github.com/Makcieh/MakiHub/issues/new?template=bug.yml)

## 1.0.0 · Public beta candidate

- Set up a local profile with an optional name, four themes and a starting dashboard. Existing libraries keep their settings.
- Schedule six Home layouts and personalize them with photos, a slideshow or muted video.
- Find installed games, launch shortcuts, see active sessions, organize collections and plan recurring play days.
- Queue YouTube links, organize playlists, use a floating player or connect a personal read-only Google client.
- Open projects from their icons, browse availability and deployment history, write notes and link local folders.
- Plan recurring tasks, use a daily board, track habits and run focus sessions.
- Choose a startup page, minimize to the tray and use rounded window corners without the white frame.
- Check for new stable releases from Settings, open release notes or send feedback through GitHub.
- Package a per-user Windows installer and a portable ZIP with SHA-256 checksums.

See the [guide](docs/guide.md) for setup, integration requirements and tracking limitations.
