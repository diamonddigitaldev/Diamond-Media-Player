<div align="center">
   <img alt="Diamond Media Player Logo" src="./docs/img/diamondmediaplayer.png" style="width:100px;height:auto;margin-bottom:1rem;" />

   # Diamond Media Player

   <p style="margin-bottom:1rem;">An Electron-based media player with advanced audio visualisation and LUFS metering capabilities.</p>
</div>

<div align="center">

  ![license](https://img.shields.io/badge/license-Apache%202.0-blue?style=flat-square)
  ![version](https://img.shields.io/badge/version-2.0.0--alpha.1-brightgreen?style=flat-square)
  ![platform](https://img.shields.io/badge/platform-Windows-lightgrey?style=flat-square)

  [![discord](https://img.shields.io/discord/667479986214666272?logo=discord&logoColor=white&style=flat-square)](https://diamonddigital.dev/discord)
  [![buy me a coffee](https://img.shields.io/badge/-Buy%20Me%20a%20Coffee-ffdd00?logo=Buy%20Me%20A%20Coffee&logoColor=000000&style=flat-square)](https://www.buymeacoffee.com/willtda)

</div>


## Overview

**Diamond Media Player** plays your audio and video files and shows you what's in them. A live visualiser follows the music, and the loudness meters show how loud it is as it plays, in LUFS and per channel.

It's made for listening closely, whether you're checking a mix against a loudness target or just watching your music move. Open a file and everything starts on its own.


## Features

- **Audio and Video** - Plays MP3, AAC, M4A, OGG, Opus and WAV audio, and MP4, WebM, MKV and OGV video.
- **Visualiser** - A spectrum display that follows the music, with five quality levels from Lowest to Highest.
- **LUFS Metering** - Live loudness readings, with the peak RMS level beside them.
- **Left and Right Meters** - Each channel has its own level meter.
- **Tempo and Pitch** - Change the speed from 50% to 150% and the pitch by up to 12 semitones either way. Link them to move together, or reset both in one click.
- **Folder Playback** - Previous and next step through the other files in the same folder, and Repeat plays the current one again.
- **Full Screen** - Press **F11** to fill the screen.
- **Simple Controls** - Everything is in one window, with the controls where you expect them, and it follows your system's light or dark theme.


## Screenshots

| Feature | Screenshot |
|---------|-----------|
| **Player** - The visualiser, level meters and LUFS reading, with the tempo, pitch and playback controls below. | ![Player](./docs/img/screenshots/audio.png) |
| **Preferences** - Choose the visualiser's quality, and whether the meters freeze while paused. | ![Preferences](./docs/img/screenshots/preferences.png) |


## Installation

Download the installer from the [releases page](https://github.com/diamonddigitaldev/Diamond-Media-Player/releases), where `<version>` is the release's version.

### Windows

1. Download `Diamond-Media-Player-Setup-<version>.exe` and run it.
2. Windows may say **"Windows protected your PC"**, as the installer isn't signed. Choose **More info**, then **Run anyway**.
3. The installer installs it for everyone on the computer, so it asks for administrator rights.
4. It adds a desktop shortcut, and one in the Start menu's **Diamond Digital Development** folder.

The `latest.yml` and `.blockmap` files on each release are for the app's updater, so you don't need to download them. The app checks for updates itself, or choose **Check for Updates** in its menu.

To go back to an earlier version, uninstall the app and install that version from the releases page.


## Usage

1. Open Diamond Media Player.
2. Choose **Open File** (or **Ctrl+O**), or drag a file onto the player. In Windows Explorer, you can also right-click a file and use **Open With**.
3. Use the playback controls to play, pause and move between files.
4. The visualiser and meters run while the file plays. Press **P** for Preferences.


## Development

To set up the development environment:

1. Clone the repository:
   ```
   git clone https://github.com/diamonddigitaldev/Diamond-Media-Player.git
   ```

2. Install dependencies:
   ```
   cd Diamond-Media-Player
   npm install
   ```

3. Run the application in development mode:
   ```
   npm start
   ```


## Building

To build the application, run the following command:

```
npm run build
```

This will create distributable packages in the `dist` folder.


## License

Diamond Media Player is licensed under the Apache 2.0 License. See the [LICENSE](LICENSE) file for details.


## Acknowledgements

- Logo designed by [TheFuturisticIdiot](https://github.com/TheFuturisticIdiot)
- Built with [Electron](https://www.electronjs.org/)
- Visualiser powered by the Web Audio API


### AI Disclosure

This project uses AI tools to aid development. Read our [AI Transparency & Quality Commitment](https://diamonddigital.dev/ai-transparency) statement for more information.


## Contact Us

* **Need help or want to chat?** [Join our Discord Server](https://diamonddigital.dev/discord)
* **Found a bug?** [Open an issue](https://github.com/diamonddigitaldev/Diamond-Media-Player/issues)
* **Have a suggestion?** [Submit a feature request](https://github.com/diamonddigitaldev/Diamond-Media-Player/issues/new?labels=enhancement)


<div align="center">
  <a href="https://diamonddigital.dev/">
  <strong>Created and maintained by</strong>
  <img align="center" alt="Diamond Digital Development Logo" src="https://diamonddigital.dev/img/png/ddd_logo_text_transparent.png" style="width:25%;height:auto" /></a>
</div>
