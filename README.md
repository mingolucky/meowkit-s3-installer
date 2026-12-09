# MeowKit-S3 firmware installer

Open the [official installer](https://mingolucky.github.io/meowkit-s3-installer/) in desktop Chrome or Edge and connect one powered MeowKit using a USB data cable.

On supported firmware (v1.0.4 or later), select **Connect MeowKit** and authorize the application port. MeowKit enters download mode over USB. Select **USB JTAG/serial debug unit**, wait for **Download connection ready**, then select **Install**. If the device runs older firmware, is blank, or restarts before you can select its port, use the **BOOT recovery** instructions on the page.

The installer verifies the complete image against SHA-256 before connecting and checks the flashed image using the loader's MD5 verification. Disconnect closes a ready session without writing flash. Back up settings before installing a complete image.

The stable release is selected by `stable/manifest.json`. Versioned images and checksums are in `firmware/`. Serve this directory over HTTPS or localhost for Web Serial.

The loader uses [esptool-js 0.6.0](https://github.com/espressif/esptool-js/tree/v0.6.0). The ESP32-S3 watchdog and reset routines in `flasher.js` are adapted from [esptool v4.9.0](https://github.com/espressif/esptool/blob/v4.9.0/esptool/targets/esp32s3.py) under [GPL-2.0-or-later](LICENSES/GPL-2.0.txt). The vendor directory contains [js-md5 v0.8.3](https://github.com/emn178/js-md5/tree/v0.8.3) under the [MIT license](LICENSES/js-md5-MIT.txt).
