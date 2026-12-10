# MeowKit-S3 firmware installer

Open the [official installer](https://mingolucky.github.io/meowkit-s3-installer/) in desktop Chrome or Edge and connect one powered MeowKit-S3 using a USB data cable.

Choose your update method at the top of the page:

- **First upgrade / not sure of your version** (selected by default): follow the BOOT steps to enter download mode, then select **Connect download port**. Use this for firmware v1.0.5 or earlier, an unknown version, or a device that cannot start normally. After installing v1.0.6 or later, future updates are BOOT-free.
- **Already running v1.0.6 or later**: turn on MeowKit-S3 normally, select **Connect MeowKit-S3** and authorize its application port. Then select the download port when prompted, without pressing BOOT.

For either method, choose **USB JTAG/serial debug unit** for the download connection, wait for **Download connection ready**, then select **Install**. The selected method stays locked while connecting or while a download connection is active.

The installer verifies the complete image against SHA-256 before connecting and checks the flashed image using the loader's MD5 verification. Disconnect closes a ready session without writing flash. Back up settings before installing a complete image.

The stable release is selected by `stable/manifest.json`. Versioned images and checksums are in `firmware/`. Serve this directory over HTTPS or localhost for Web Serial.

The loader uses [esptool-js 0.6.0](https://github.com/espressif/esptool-js/tree/v0.6.0). The ESP32-S3 watchdog and reset routines in `flasher.js` are adapted from [esptool v4.9.0](https://github.com/espressif/esptool/blob/v4.9.0/esptool/targets/esp32s3.py) under [GPL-2.0-or-later](LICENSES/GPL-2.0.txt). The vendor directory contains [js-md5 v0.8.3](https://github.com/emn178/js-md5/tree/v0.8.3) under the [MIT license](LICENSES/js-md5-MIT.txt).

## Local preview

From the installer repository directory, run `python -m http.server 8766 --bind 127.0.0.1`, then open [http://127.0.0.1:8766/](http://127.0.0.1:8766/) in desktop Chrome or Edge. Localhost supports Web Serial; do not open `index.html` as a local file. The preview uses the same `stable/manifest.json`, firmware BIN, and checksum as the public installer.
