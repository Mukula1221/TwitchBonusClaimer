# Twitch Bonus Claimer

After you watch a Twitch channel for a while, a chest-shaped bonus button appears below the chat. Clicking it gives you 50 channel points. This extension finds the chest and clicks it for you. It works in Edge, Chrome, and Firefox.

[繁體中文](../README.md) · [日本語](README.ja.md)

## Features

- Clicks the chest as soon as it appears, after a random 0.8–2.5 second pause.
- Counts a claim only when Twitch accepts it. If a claim fails or a click does nothing, it waits 30 seconds before trying again.
- Keeps working when you switch channels from the sidebar.
- The toolbar popup turns auto-claim on or off and shows how many chests you claimed, the approximate points, and claims per channel.
- The popup's "This tab" section shows the channel, how long you've been there, and whether the points area and the chest were found.
- The interface is available in 17 languages. It follows your browser by default, and you can pick one in Settings.
- The GitHub Releases version checks for a new version once a day and tells you in the popup.
- Stats stay in this browser (`chrome.storage.local`) and are never sent anywhere.

## Install

Download the latest version from [Releases](https://github.com/Mukula1221/TwitchBonusClaimer/releases/latest). "Source code (zip)", which GitHub adds to every release, is not the file to install.

### Edge and Chrome

1. Download `twitch-bonus-claimer-<version>.zip` and extract it to a folder you'll keep.
2. Open the extensions page: `chrome://extensions` in Chrome, `edge://extensions` in Edge.
3. Turn on Developer mode (top right in Chrome, bottom left in Edge).
4. Click "Load unpacked" and pick the extracted folder, the one that has `manifest.json` in it.
5. Pin the extension to the toolbar to see your stats easily.

When a new version is out, the popup tells you. Extract the new version to a new folder and load it the same way. Your stats stay. Don't click "Remove" first: removing the extension deletes its stats.

### Firefox

The Firefox version isn't on the Firefox Add-ons site yet, so you load it as a temporary add-on. Firefox removes it when it closes.

1. Download `twitch-bonus-claimer-<version>-firefox.zip`. You don't need to extract it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click "Load Temporary Add-on…" and choose the zip.

The Firefox version doesn't run in private windows.

## Use

1. Sign in to Twitch.
2. Open any channel and watch as usual. The tab can stay in the background.
3. Chests are claimed automatically. Click the toolbar icon to see your stats.
4. "Settings" at the bottom of the popup lets you change the language, check for updates, and read the release notes.

## Notes

- **You must be signed in.** Twitch doesn't show chests when you're signed out.
- **Keep the chat open.** The chest appears below the chat box.
- **The chest comes about every 15 minutes on the same channel.** After you switch channels, stay a while.
- **Points are estimates**, at 50 points per claim. Subscriber bonuses give more.
- **Checking for updates contacts GitHub.** It sends one request without cookies to `api.github.com` to ask for the latest version number. No stats or settings are sent. You can turn off "Check every day" in Settings. Store versions never contact GitHub.
- Automation tools may go against Twitch's terms of service. Use at your own discretion.
