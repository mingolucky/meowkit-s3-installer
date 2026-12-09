# MeowKit BOOT-free installer preview

Test page: **https://mingolucky.github.io/meowkit-s3-installer/preview/boot-free/**. The main installer is unchanged. This page writes the real firmware selected by the published stable manifest; it is not a simulation. The manifest currently selects the original **v1.0.4**, which does not contain the new local firmware fix described below.

Use desktop Chrome or Edge over HTTPS or localhost, a USB data cable, and one MeowKit at a time. Close PC Monitor and other serial applications before connecting.

## Update flow

1. Wait for the SDK, release metadata, and complete firmware image to load. The image's published SHA-256 is verified before **Connect MeowKit** becomes available, so a connected downloader never waits for a firmware download.
2. Turn on MeowKit running **v1.0.4 or later**, select **Connect MeowKit**, and choose its application USB port. The installer opens and closes a normal connection, then requests download mode through a 1200-baud connection.
3. After the application port disconnects, select **Select download port** and choose **USB JTAG/serial debug unit**. This explicit click grants browser access to the download interface. Immediately after selection, the installer connects to the ROM, disables its watchdogs, and loads the flashing stub.
4. When **Download connection ready** appears, select **Install**. The existing connection and preloaded image are used to write the complete firmware at `0x0`, verify the written image through esptool's MD5 check, and request a restart.

The first chooser also accepts a device already in download mode and immediately establishes its connection. Application and download interfaces are not matched automatically: Web Serial cannot prove they belong to the same physical board. Select the intended device yourself.

While a download session is ready, all port-selection controls are disabled. **Disconnect** releases that session without installing and allows a fresh selection. **Cancel** only stops application-port preparation and waiting; it cannot undo a download-mode request already sent. Installation has no Cancel action. Keep USB connected while writing. A disconnect or restart request alone is not reported as a confirmed successful boot.

Back up saved settings. A complete image can overwrite them even with **Erase all flash** unchecked; full erase additionally removes data elsewhere in internal flash. Use the collapsed **BOOT recovery** steps for a first installation, older firmware, or an application that cannot start.

## Legacy v1.0.4 reset during the permission dialog

Some original v1.0.4 builds can restart about **9 seconds** after entering download mode, including while the browser's first download-port permission chooser is open. The early boot-cookie constructor jumps into the ROM downloader before ESP-IDF startup reaches its normal RTC-watchdog disable step. The inherited RTC watchdog can therefore reset the board before browser authorization finishes.

A web page cannot open the unapproved serial port or disable that hardware watchdog while the permission dialog is still pending. Preloading the image and opening the selected port immediately reduce delays after authorization; they cannot fix this earlier, unauthorized window.

The local firmware fix in **`src/system/usb_download.cpp`** disables the RTC watchdog and super watchdog before that early ROM jump. If the board restarts while selecting its port, **compile and flash the updated local firmware once**. The preview's published v1.0.4 binary does not include this source change. Installing that old image does not apply the fix and can replace firmware that already contains it.

## Frontend implementation

This is a static GitHub Pages page with no backend or build tools:

- `installer.js` preloads the SDK, manifest, and verified image; manages the connection session; and locks concurrent actions using its phase state. Stage changes and diagnostic messages have elapsed-time timestamps. Progress updates do not repeat stage log entries, and errors automatically open the installation log.
- `serial.js` exports `prepareDownload()` for the application-to-ROM request and `chooseDownloadPort()` for a chooser invoked directly from a user click. Preparation returns either an already selected ROM port or a reason to ask for an explicit download-port selection.
- `flasher.js` exports `loadSdk()`, `loadRelease()`, `downloadImage()`, `openDownload()`, and `flashFirmware()`. `openDownload({sdk, port, status, log})` opens and retains the connection, releases DTR/RTS, detects the chip, disables watchdogs before further chip queries, and uploads the stub. It returns a session with `port`, `loader`, idempotent `close()`, and `closed`. `flashFirmware({session, bytes, erase, status, log})` uses that session and verified `Uint8Array` without another download or connection; its `finally` closes the session.

A disconnected ready session is discarded and closed before another selection is enabled. A failed flash also requires a fresh selection after cleanup. The UI never closes a session concurrently with an active flash. Leaving a ready page makes a best-effort close request; leaving during installation triggers the browser's unload warning. `?v=2` on the controller and local module imports refreshes the revised module graph.

The SDK is pinned to [Espressif esptool-js v0.6.0](https://github.com/espressif/esptool-js/tree/v0.6.0), loaded from unpkg. Watchdog and RTC-reset backports follow [Espressif esptool v4.9.0](https://github.com/espressif/esptool/blob/v4.9.0/esptool/targets/esp32s3.py) and the firmware project's `build_scripts/esptool_meowkit.py`; their **GPL-2.0-or-later** license is preserved in [LICENSES/GPL-2.0.txt](LICENSES/GPL-2.0.txt). The SDK retains its upstream license.

Write verification uses the locally vendored `vendor/md5.min.js` from [emn178/js-md5 v0.8.3](https://github.com/emn178/js-md5/tree/v0.8.3), with its [MIT license](LICENSES/js-md5-MIT.txt).

For local UI inspection, serve the repository root with `python -m http.server 8000` and open `http://localhost:8000/preview/boot-free/`. Loading the SDK still requires internet access.

## Release scope and validation

This frontend change does not modify the stable manifest, firmware images, or published checksums. Existing release directories remain immutable. The new page and local firmware fix still require physical-device verification; no successful hardware validation is claimed here. In particular, verify the first permission handoff, a held ready connection, disconnect cleanup, a complete verified write, and starting the installed firmware before replacing the main installer.
