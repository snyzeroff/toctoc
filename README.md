# Toc Toc

A small app to ping and chat between a Windows PC and a Mac: one click and the other computer shows a
little notification that shakes and plays a sound. It also has a full conversation with channels,
folders, formatted text, pictures, drawings and shared checklists.

## Install

**On Windows**
Download `Toc.Toc_x.y.z_x64-setup.exe` from the
[latest release](https://github.com/snyzeroff/toctoc/releases/latest) and double-click it.
If Windows shows a blue "Windows protected your PC" screen, click **More info**, then **Run anyway**
(the app has no paid code-signing certificate).
If the installer says the old version can't be uninstalled, click **OK**, choose
**Do not uninstall**, then **Next** and **Install**: it installs over the old one.

**On a Mac**
Download `Toc.Toc_x.y.z_universal.dmg` from the same page, open it and drag **Toc Toc** into
**Applications**. macOS blocks apps that aren't from the App Store or signed by Apple. If it says
Toc Toc "is damaged" or "can't be opened", open **Terminal** (Spotlight → "Terminal"), paste this
line and press Enter, then open Toc Toc again:

```bash
xattr -cr "/Applications/Toc Toc.app"
```

Alternatively: **System Settings → Privacy & Security**, scroll down, **Open Anyway** next to
Toc Toc.

**Plan B on a Mac: build it on the Mac itself** (nothing gets blocked, 5–10 minutes the first time):

```bash
git clone https://github.com/snyzeroff/toctoc.git toctoc
```

```bash
bash toctoc/scripts/installer-mac.sh
```

The script checks the tools it needs (and offers to install what's missing), builds Toc Toc, puts
it in Applications and opens it.

You only install by hand once: from version 0.4.0 on, Toc Toc **updates itself** (see below).

## Pair the two computers (once)

1. Open Toc Toc on both computers.
2. On one: **Create a code**. An 8-character code appears.
3. On the other: **I have a code**, type it, then **Pair**.

That's it: no account, no router or firewall settings, and it works when the computers are on
different networks. The code is valid for 10 minutes and works once.

## Using Toc Toc

**Ping**: one click on the Toc Toc icon (Windows: near the clock; Mac: in the menu bar), or
**Ctrl + Alt + P** (Windows) / **⌘ ⌥ P** (Mac). Right-click the icon for the menu (quick message,
conversation, Do not disturb, Settings, Quit). Closing the window doesn't quit Toc Toc.

**Conversation** (main window): write at the bottom. Formatting with the buttons above the box or
`**bold**`, `*italic*`, lists with `- `, code between backticks, links. **Pictures**: picture
button, Ctrl + V to paste, or drag and drop. **Drawing**: pencil button (colours, thickness,
eraser, undo). Click a received picture to enlarge it, then **Draw on it** to annotate and send it
back. Enter sends, Shift + Enter adds a new line. Hover over a message to **Copy** it.

**Checklists**: the checklist button opens a small editor. One item per line: **Enter** adds a
line, **Tab** indents it under the previous one (sub-item), **Shift + Tab** outdents. Click the box
to turn a line into a plain bullet point. Then, right in the conversation: tick and untick, **Add an
item…**, hover a line for **+** (add below), **•/☐** (change type) and **×** (delete), double-click
to edit. Changes appear instantly on the other computer.

**Channels and folders** (left sidebar):

- **+** at the top: new channel or new folder. Right-click a folder to create one *inside* it —
  folders can contain folders.
- **Sort**: drag a channel or folder onto a folder to put it inside, or between two lines to
  reorder. Or right-click → **Move to ›** and pick a folder (or **Top level**).
- **Right-click** (or **⋯** on hover): Rename (also by double-click), **Colour and icon…**, Delete.
  Deleting a folder loses nothing (its contents move up one level); deleting a channel deletes its
  messages for both of you (you're asked to confirm). "General" always exists.
- A red badge counts unread messages per channel.
- The **▯** button (top left) hides or shows the sidebar; drag its right edge to change its width
  (double-click the edge: original size). In a narrow window the sidebar opens over the conversation.
- The sidebar is **the same on both computers**; only open/closed folders and the width are local.

**Quick message window**: **Ctrl + Alt + M** / **⌘ ⌥ M** opens a small window in the middle of the
screen with the latest messages and a channel menu. Esc or clicking elsewhere hides it; **⤢**
expands to the full conversation. Clicking a notification opens it on that message's channel.

**Shortcuts** can all be changed in Settings: click one, then press the keys you want. If a shortcut
is already used by another app, Toc Toc shows it in red — pick another one.

## Settings (per computer)

Your name (shown on the other computer), sound (five built-in sounds or your own file), volume,
position, size and display time of the notification, shortcuts, Do not disturb, open at login,
updates, and **Clear history** (this computer only). Open them with the gear at the top right.

A Mac can't vibrate: the "vibration" is the notification shaking on screen.

## Automatic updates

Toc Toc checks for a new version at launch and every 6 hours, downloads it in the background, then
shows a **"Toc Toc x.y is ready to install"** bar with a **Restart** button. You can also check in
**Settings → Updates → Check now**.

## Privacy

- Messages and pictures go through a free public relay (ntfy.sh). They are **end-to-end
  encrypted**: the relay only sees unreadable data on a channel with an unguessable name. Large
  messages (pictures) stay there for at most 3 hours, still encrypted.
- No account, name or email address is sent anywhere. Your optional display name travels encrypted.
- History is stored **unencrypted on each computer** (in Toc Toc's settings folder), like most chat
  apps. **Unpair this computer** forgets the pairing on both sides.

## Good to know

- Both computers need Internet and Toc Toc running.
- If the other computer was off or asleep, it gets the last 10 minutes of messages when it wakes up;
  older ones are lost.
- Under each sent message: "✓" once it has left, "✓✓ received" once the other computer got it. If it
  couldn't be sent, a **Retry** button appears.
- Both computers should run the same version for the newest features.
- Pictures: 8 MB max; large photos are shrunk automatically.

## For whoever handles the technical side

**Publishing a new version** (the installed apps then update themselves):

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.
2. Commit, then tag and push:

```powershell
git tag v0.6.1
```

```powershell
git push origin main v0.6.1
```

GitHub builds the Mac and Windows versions (about 15 minutes) and publishes the release with
`latest.json`. This needs the repository to stay **public** and the signing key to be stored in the
repository secrets as `TAURI_SIGNING_PRIVATE_KEY`. The key lives on the PC in
`%USERPROFILE%\.tauri\toctoc-updater.key`: **keep a backup** — without it, no update can be sent to
the apps already installed.

**Building by hand**: `npm install`, then `npx tauri build --bundles nsis` on Windows
(`src-tauri\target\release\bundle\nsis\`), or `npx tauri build --target universal-apple-darwin
--bundles dmg` on a Mac. The **Installers** workflow (Actions tab → Run workflow) builds both
without publishing.

**Testing two computers on one PC**: `scripts/essai.sh` starts two copies with separate settings
(`TOCTOC_PROFILE` variable); `scripts/cdp.mjs` drives their interface.
