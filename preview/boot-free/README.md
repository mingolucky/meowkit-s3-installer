# meowkit-s3-installer

BOOT-free test installer: **https://mingolucky.github.io/meowkit-s3-installer/preview/boot-free/**. The original installer homepage is unchanged. This page writes the real published v1.0.4 firmware; it is not a simulation.

Use Chrome or Edge on a desktop computer. Web Serial requires HTTPS or localhost, a USB data cable, and exclusive access to MeowKit's serial port. Close PC Monitor and other serial applications before connecting.

## Routine updates without BOOT

1. Turn on MeowKit running firmware **v1.0.4 or later** and connect its USB data cable.
2. Select **Connect MeowKit** and choose its application USB port. The installer opens and closes the normal serial connection, then requests download mode through a 1200-baud connection.
3. Keep USB connected. After the application port disconnects, select **Select download port** and choose **USB JTAG/serial debug unit**. The browser requires this explicit click to authorize the new download interface. This step is still explicit when a port was authorized previously.
4. Select **Install**. The installer downloads the published complete firmware image, verifies its SHA-256 checksum, writes it at address `0x0`, verifies the written image through esptool's MD5 check, and requests a restart.

The initial **Connect MeowKit** chooser also accepts a device that is already in download mode; it can proceed directly to **Install**. The installer does not automatically match an application port to a newly enumerated download port. Web Serial cannot prove that the two interfaces belong to the same board, so connect one MeowKit at a time and select its port yourself.

**Cancel** stops connection preparation and waiting; it cannot undo a download-mode request already sent to the device. Installation has no Cancel action. Keep the cable connected while downloading, erasing, writing, or restarting. A disconnected ready port and every failed installation discard the stored port, so a retry requires a fresh selection. A USB disconnect or restart request alone is not reported as a confirmed successful boot.

Back up saved settings before installing. A complete firmware image can overwrite them even when **Erase all flash** is unchecked. Full erase additionally removes data elsewhere in internal flash.

## BOOT recovery

Use the collapsed **Need BOOT recovery?** instructions on the page for a first installation, older firmware, or a device that cannot start normally. Enter download mode manually, then select **Connect download port** and **Install**. An interrupted installation can also be retried through the download port.

## Implementation

This is a static GitHub Pages site with no build tools or backend:

- `installer.js` controls page state, port selection, progress, cancellation during preparation, and the warning when leaving an active installation. Only one operation can run at a time, including browser port choosers. Installer actions remain disabled until both the SDK and release manifest load; a load failure offers **Reload installer**.
- `serial.js` exports `prepareDownload()` for the application-to-download handoff and `chooseDownloadPort()` for a chooser called directly from a user click. Preparation returns either a selected download port or a reason to request an explicit download-port selection.
- `flasher.js` exports `loadSdk()`, `loadRelease()`, and `flashFirmware()`. It uses Espressif's pinned [esptool-js v0.6.0](https://github.com/espressif/esptool-js/tree/v0.6.0), loaded from unpkg. The published SHA-256 verifies the download, and esptool's MD5 comparison verifies the written image before a restart is requested.

`flasher.js` includes ESP32-S3 USB watchdog and RTC reset compatibility logic adapted from [Espressif esptool v4.9.0](https://github.com/espressif/esptool/blob/v4.9.0/esptool/targets/esp32s3.py) and the firmware project's `build_scripts/esptool_meowkit.py`. These backports retain **GPL-2.0-or-later** licensing; see [LICENSES/GPL-2.0.txt](LICENSES/GPL-2.0.txt). The SDK retains its upstream license.

The SDK's write verification uses the locally vendored `vendor/md5.min.js` from [emn178/js-md5 v0.8.3](https://github.com/emn178/js-md5/tree/v0.8.3). Its MIT license is preserved in [LICENSES/js-md5-MIT.txt](LICENSES/js-md5-MIT.txt).

For local UI inspection, serve the repository root on localhost with `python -m http.server 8000`, and open `http://localhost:8000/preview/boot-free/`. SDK loading still requires an internet connection.

## Releases and validation

Each release lives in `firmware/vX.Y.Z/` with the complete `meowkit-s3-vX.Y.Z.bin` and its `SHA256SUMS.txt`. `stable/manifest.json` selects the current release, version, and image path. Published firmware files and checksums remain immutable. Frontend changes do not require a firmware version bump.

This test frontend has not been validated on physical hardware. Verify USB re-enumeration, the browser's second permission prompt, successful flashing, and starting the new firmware before replacing the main installer. BOOT recovery remains available when automatic preparation is unavailable or unconfirmed.
