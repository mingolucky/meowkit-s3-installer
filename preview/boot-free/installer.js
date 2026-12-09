import { prepareDownload, chooseDownloadPort } from "./serial.js";
import { loadSdk, loadRelease, flashFirmware } from "./flasher.js";

const $ = id => document.getElementById(id);
const manifestUrl = new URL("../../stable/manifest.json", location.href);
const flashPhases = new Set(["downloading", "connecting", "erasing", "writing", "restarting"]);
const busyPhases = new Set(["loading", "selecting", "preparing", "waiting", "cancelling", ...flashPhases]);
let sdk, release, port, controller;
let phase = "loading";

function actions() {
  const busy = busyPhases.has(phase);
  const loaded = Boolean(sdk && release);
  $("connect").disabled = busy || (!loaded && phase !== "load-error");
  $("download-port").disabled = busy || !loaded;
  $("recovery-connect").disabled = busy || !loaded;
  $("install").hidden = !port;
  $("install").disabled = busy || !loaded || !port || phase !== "ready";
  $("erase").disabled = busy || !loaded;
  $("cancel").hidden = !["preparing", "waiting", "cancelling"].includes(phase);
  $("cancel").disabled = phase === "cancelling";
}

function status(next, message, progress) {
  phase = next;
  $("status").textContent = message;
  $("status").dataset.state = next;
  $("progress").hidden = !flashPhases.has(next);
  if (progress === undefined) $("progress").removeAttribute("value");
  else $("progress").value = progress;
  actions();
}

function log(message) {
  const lines = ($("log").textContent + String(message) + "\n").split("\n");
  $("log").textContent = lines.slice(-150).join("\n");
}

function message(error) {
  if (error?.name === "NotFoundError") return "No port selected. Connect MeowKit and try again when ready.";
  if (error?.name === "AbortError") return "Connection cancelled. You can connect again when ready.";
  if (error?.name === "NotAllowedError" || error?.name === "SecurityError")
    return "Serial port access was not allowed. Check your browser's site permissions, then try again.";
  if (/open|busy|access|locked|in use/i.test(String(error)))
    return "Could not open the USB port. Close PC Monitor and other serial applications, then try again.";
  return error?.message || String(error);
}

function needPort(text, next = "permission") {
  port = undefined;
  $("download-port").hidden = false;
  status(next, text);
}

function ready(selected) {
  if (selected.connected === false) {
    needPort("The selected port disconnected. Reconnect MeowKit, then select its download port again.");
    return;
  }
  port = selected;
  $("download-port").hidden = true;
  status("ready", `Download port selected. Select Install v${release.manifest.version} to continue.`);
}

async function initialize() {
  sdk = release = port = undefined;
  if (!("serial" in navigator) || !window.isSecureContext) {
    status("unsupported", !window.isSecureContext ? "Open this installer over HTTPS or localhost." :
      "Use a desktop browser with Web Serial, such as Chrome or Edge.");
    return;
  }
  status("loading", "Loading installer…");
  try {
    [sdk, release] = await Promise.all([loadSdk(), loadRelease(manifestUrl)]);
    $("version").textContent = `Latest stable version: v${release.manifest.version}`;
    $("install").textContent = `Install v${release.manifest.version}`;
    status("idle", "Turn on MeowKit and connect a USB data cable, then select Connect MeowKit.");
  } catch (error) {
    sdk = release = undefined;
    $("connect").textContent = "Reload installer";
    status("load-error", "Could not load the installer. Check your connection, then select Reload installer.");
    log(error);
  }
}

$("connect").addEventListener("click", async () => {
  if (busyPhases.has(phase)) return;
  if (phase === "load-error") { location.reload(); return; }
  if (!sdk || !release) return;
  controller = new AbortController();
  const signal = controller.signal;
  port = undefined;
  $("download-port").hidden = true;
  status("selecting", "Select the MeowKit USB port in your browser.");
  try {
    // Invoke the chooser within this click, before any asynchronous work.
    const result = await prepareDownload({ signal, status: (...args) => {
      if (!signal.aborted) status(...args);
    } });
    if (signal.aborted) throw new DOMException("Connection cancelled", "AbortError");
    if (result.port) { ready(result.port); return; }
    const text = result.reason === "timeout"
      ? "Download mode was not confirmed. Select the download port if it is available, reconnect and try again, or use BOOT recovery below."
      : "The application USB port disconnected. Select the download port to grant browser permission and continue.";
    needPort(text);
  } catch (error) {
    port = undefined;
    status(error?.name === "AbortError" || error?.name === "NotFoundError" ? "idle" : "error", message(error));
    if (error?.name !== "AbortError" && error?.name !== "NotFoundError") log(error);
  } finally {
    controller = undefined;
  }
});

async function selectDownloadPort() {
  if (busyPhases.has(phase) || !sdk || !release) return;
  port = undefined;
  status("selecting", "Select USB JTAG/serial debug unit for your MeowKit.");
  try {
    // This function is called directly by either download-port button.
    ready(await chooseDownloadPort());
  } catch (error) {
    needPort(message(error), error?.name === "NotFoundError" ? "permission" : "error");
    if (error?.name !== "NotFoundError") log(error);
  }
}
$("download-port").addEventListener("click", selectDownloadPort);
$("recovery-connect").addEventListener("click", selectDownloadPort);
$("cancel").addEventListener("click", () => {
  if (!controller || !["preparing", "waiting"].includes(phase)) return;
  controller.abort();
  status("cancelling", "Cancelling the connection request…");
});

$("install").addEventListener("click", async () => {
  if (phase !== "ready" || !sdk || !release || !port) return;
  if (port.connected === false) {
    needPort("MeowKit disconnected. Reconnect it, then select its download port again.");
    return;
  }
  const selected = port;
  const erase = $("erase").checked;
  status("downloading", "Downloading and verifying firmware…");
  try {
    const result = await flashFirmware({ sdk, port: selected, release, erase, status, log });
    if (!result.written) throw new Error("Firmware installation was not completed.");
    port = undefined;
    $("download-port").hidden = true;
    status("finished", result.restartError
      ? "Firmware installed, but automatic restart was not confirmed. Turn MeowKit off and on to start the new firmware."
      : "Firmware installed. A restart was requested. If MeowKit does not start, turn it off and on.");
  } catch (error) {
    needPort(`Installation stopped. ${message(error)} Select the download port again before retrying.`, "error");
    log(error);
  }
});

navigator.serial?.addEventListener("disconnect", event => {
  if ((event.port || event.target) !== port) return;
  port = undefined;
  if (phase === "ready") {
    needPort("MeowKit disconnected. Reconnect it, then select its download port. If it starts normally, select Connect MeowKit again.");
  } else {
    // A reset during the final restart is expected; let the flasher finish
    // cleanup before enabling another operation after any other disconnect.
    actions();
  }
});

window.addEventListener("beforeunload", event => {
  if (flashPhases.has(phase)) {
    event.preventDefault();
    event.returnValue = "";
  }
});

initialize();
