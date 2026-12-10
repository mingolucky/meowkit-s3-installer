# MeowKit-S3 BOOT-free firmware installer

Open the [official installer](https://mingolucky.github.io/meowkit-s3-installer/) in desktop Chrome or Edge and connect one powered MeowKit-S3 using a USB data cable.

On devices already running firmware v1.0.6 or later, select **Connect MeowKit-S3** and authorize the application port. MeowKit-S3 enters download mode over USB. Select **USB JTAG/serial debug unit**, wait for **Download connection ready**, then select **Install**. If the device runs v1.0.5 or earlier, is blank, or cannot start normally, use the **BOOT recovery** instructions on the page to install v1.0.6 or later first. Subsequent updates use the BOOT-free flow.

The installer verifies the complete image against SHA-256 before connecting and checks the flashed image using the loader's MD5 verification. Disconnect closes a ready session without writing flash. Back up settings before installing a complete image.

The stable release is selected by `stable/manifest.json`. Versioned images and checksums are in `firmware/`. Serve this directory over HTTPS or localhost for Web Serial.

The loader uses [esptool-js 0.6.0](https://github.com/espressif/esptool-js/tree/v0.6.0). The ESP32-S3 watchdog and reset routines in `flasher.js` are adapted from [esptool v4.9.0](https://github.com/espressif/esptool/blob/v4.9.0/esptool/targets/esp32s3.py) under [GPL-2.0-or-later](LICENSES/GPL-2.0.txt). The vendor directory contains [js-md5 v0.8.3](https://github.com/emn178/js-md5/tree/v0.8.3) under the [MIT license](LICENSES/js-md5-MIT.txt).

## Local preview

From the installer repository directory, run `python -m http.server 8766 --bind 127.0.0.1`, then open [http://127.0.0.1:8766/](http://127.0.0.1:8766/) in desktop Chrome or Edge. Localhost supports Web Serial; do not open `index.html` as a local file. The preview uses the same `stable/manifest.json`, firmware BIN, and checksum as the public installer.

## Shopify download page

Paste [`shopify/download.liquid`](shopify/download.liquid) into the Download page's Custom Liquid section. It uses the official installer scripts and stable firmware manifest hosted by GitHub Pages. The page ends after the BOOT recovery section, without extra firmware-download or standalone-installer links.
