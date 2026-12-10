import { prepareDownload, chooseDownloadPort } from "./serial.js?v=1.0.6-flows";
import { loadSdk, loadRelease, downloadImage, openDownload, flashFirmware } from "./flasher.js?v=1.0.6-flows";

const $ = id => document.getElementById(id);
const manifestUrl = new URL($("installer").dataset.manifest, document.baseURI);
const flashPhases = new Set(["installing", "erasing", "writing", "verifying", "restarting"]);
const busyPhases = new Set(["loading", "preloading", "selecting", "preparing", "waiting", "cancelling", "connecting", "disconnecting", ...flashPhases]);
const started = performance.now();
let sdk, release, bytes, session, controller;
let phase = "initializing";
let flow = "boot";

function flowLocked() {
  return Boolean(session) || (busyPhases.has(phase) && !["loading", "preloading"].includes(phase));
}

function readyMessage() {
  return flow === "boot"
    ? "Firmware is ready. Follow the BOOT steps above, then select Connect download port."
    : "Firmware is ready. Turn on MeowKit-S3 and connect a USB data cable, then select Connect MeowKit-S3.";
}

function actions() {
  const busy = busyPhases.has(phase);
  const loaded = Boolean(sdk && release && bytes);
  $("boot-steps").hidden = flow !== "boot";
  $("boot-free-steps").hidden = flow !== "boot-free";
  $("flow-boot").checked = flow === "boot";
  $("flow-boot-free").checked = flow === "boot-free";
  $("flow-boot").disabled = $("flow-boot-free").disabled = flowLocked();
  $("connect").hidden = phase !== "load-error" && (flow !== "boot-free" || Boolean(session));
  $("recovery-connect").hidden = phase === "load-error" || flow !== "boot" || Boolean(session) || !$("download-port").hidden;
  $("connect").disabled = busy || Boolean(session) || (!loaded && phase !== "load-error");
  $("download-port").disabled = busy || Boolean(session) || !loaded;
  $("recovery-connect").disabled = busy || Boolean(session) || !loaded;
  $("install").hidden = !session;
  $("install").disabled = busy || !loaded || !session || phase !== "ready";
  $("disconnect").hidden = !session;
  $("disconnect").disabled = busy || phase !== "ready";
  $("erase").disabled = busy || !loaded;
  $("cancel").hidden = !["preparing", "waiting", "cancelling"].includes(phase);
  $("cancel").disabled = phase === "cancelling";
}

function log(message) {
  const text = String(message).replace(/\r/g, "").trimEnd();
  if (!text) return;
  const time = ((performance.now() - started) / 1000).toFixed(3);
  const entries = text.split("\n").map(line => `[+${time}s] ${line}`).join("\n");
  const lines = ($("log").textContent + entries + "\n").split("\n");
  $("log").textContent = lines.slice(-200).join("\n");
}

function status(next, text, progress) {
  if (next !== phase) log(`${next}: ${text}`);
  phase = next;
  $("status").textContent = text;
  $("status").dataset.state = next;
  $("progress").hidden = !busyPhases.has(next) || ["selecting", "cancelling", "disconnecting"].includes(next);
  if (progress === undefined) $("progress").removeAttribute("value");
  else $("progress").value = progress;
  if (next === "error" || next === "load-error") $("log-details").open = true;
  actions();
}

function message(error) {
  if (error?.name === "NotFoundError") return "No port selected. Follow the steps above and try again when ready.";
  if (error?.name === "AbortError") return "Connection cancelled. You can connect again when ready.";
  if (error?.name === "NotAllowedError" || error?.name === "SecurityError")
    return "Serial port access was not allowed. Check your browser's site permissions, then try again.";
  if (error?.name === "NetworkError" && /open|lost|disconnect/i.test(String(error)))
    return "The USB port could not be opened or disappeared. Reconnect MeowKit-S3 and try again. For older or unknown firmware, choose First upgrade / not sure of your version above and follow the BOOT steps.";
  if (/busy|access|locked|in use/i.test(String(error)))
    return "Could not open the USB port. Close PC Monitor and other serial applications, then try again.";
  return error?.message || String(error);
}

function needPort(text, next = "permission") {
  session = undefined;
  $("download-port").hidden = false;
  status(next, text);
}

async function closeSession(active) {
  if (session === active) session = undefined;
  try {
    await active?.close();
    return true;
  } catch (error) {
    log(`Connection cleanup: ${message(error)}`);
    $("log-details").open = true;
    return false;
  }
}

async function connectDownload(selected) {
  if (selected.connected === false) throw new Error("The selected download port disconnected. Reconnect MeowKit-S3 and select it again.");
  status("connecting", "Opening the download connection immediately...");
  const active = await openDownload({ sdk, port: selected, status, log });
  if (active.closed || selected.connected === false) {
    await closeSession(active);
    throw new Error("The download connection was lost. Reconnect MeowKit-S3 and select its port again.");
  }
  session = active;
  $("download-port").hidden = true;
  status("ready", `Download connection ready. Firmware is preloaded. Select Install v${release.manifest.version}, or Disconnect to release the port.`);
}

async function releaseReady(text, next = "permission") {
  if (phase !== "ready" || !session) return;
  const active = session;
  session = undefined;
  status("disconnecting", "Releasing the download connection...");
  const closed = await closeSession(active);
  needPort(closed ? text : "The connection could not be fully released. Reconnect the USB cable before selecting the download port again.", closed ? next : "error");
}

async function initialize() {
  sdk = release = bytes = session = undefined;
  if (!("serial" in navigator) || !window.isSecureContext) {
    status("unsupported", !window.isSecureContext ? "Open this installer over HTTPS or localhost." :
      "Use a desktop browser with Web Serial, such as Chrome or Edge.");
    return;
  }
  status("loading", "Loading installer...");
  try {
    [sdk, release] = await Promise.all([loadSdk(), loadRelease(manifestUrl)]);
    $("version").textContent = `Latest stable version: v${release.manifest.version}`;
    $("install").textContent = `Install v${release.manifest.version}`;
    status("preloading", "Downloading and verifying firmware before connecting...");
    bytes = await downloadImage(release);
    log(`Firmware preloaded and verified: ${bytes.byteLength} bytes.`);
    status("idle", readyMessage());
  } catch (error) {
    sdk = release = bytes = undefined;
    $("connect").textContent = "Reload installer";
    status("load-error", "Could not preload the installer and firmware. Check your connection, then select Reload installer.");
    log(error);
  }
}

$("connect").addEventListener("click", async () => {
  if (busyPhases.has(phase) || session) return;
  if (phase === "load-error") { location.reload(); return; }
  if (!sdk || !release || !bytes) return;
  controller = new AbortController();
  const signal = controller.signal;
  $("download-port").hidden = true;
  status("selecting", "Select the MeowKit-S3 USB port in your browser.");
  try {
    const result = await prepareDownload({ signal, status: (...args) => {
      if (!signal.aborted) status(...args);
    } });
    if (signal.aborted) throw new DOMException("Connection cancelled", "AbortError");
    if (result.port) { await connectDownload(result.port); return; }
    needPort(result.reason === "timeout"
      ? "Download mode was not confirmed. Select the download port if available, or choose First upgrade / not sure of your version above to use BOOT."
      : "The application USB port disconnected. Select the download port now; the installer will open it immediately after selection.");
  } catch (error) {
    await closeSession(session);
    const cancelled = error?.name === "AbortError" || error?.name === "NotFoundError";
    if (cancelled) status("idle", message(error));
    else { needPort(message(error), "error"); log(error); }
  } finally {
    controller = undefined;
  }
});

for (const id of ["flow-boot", "flow-boot-free"]) {
  $(id).addEventListener("change", () => {
    if (flowLocked()) { actions(); return; }
    if (!$(id).checked) return;
    flow = $(id).value;
    if (sdk && release && bytes && !busyPhases.has(phase)) {
      $("download-port").hidden = true;
      status("idle", readyMessage());
    } else actions();
  });
}

async function selectDownloadPort() {
  if (busyPhases.has(phase) || session || !sdk || !release || !bytes) return;
  status("selecting", "Select USB JTAG/serial debug unit. The installer will connect immediately.");
  try {
    await connectDownload(await chooseDownloadPort());
  } catch (error) {
    await closeSession(session);
    needPort(message(error), error?.name === "NotFoundError" ? "permission" : "error");
    if (error?.name !== "NotFoundError") log(error);
  }
}
$("download-port").addEventListener("click", selectDownloadPort);
$("recovery-connect").addEventListener("click", selectDownloadPort);
$("cancel").addEventListener("click", () => {
  if (!controller || !["preparing", "waiting"].includes(phase)) return;
  controller.abort();
  status("cancelling", "Cancelling the connection request...");
});
$("disconnect").addEventListener("click", () => {
  void releaseReady("Connection released. Select the download port again to reconnect.");
});

$("install").addEventListener("click", async () => {
  if (phase !== "ready" || !session || !bytes) return;
  if (session.closed || session.port.connected === false) {
    await releaseReady("MeowKit-S3 disconnected. Reconnect it, then select the download port again.", "error");
    return;
  }
  const active = session;
  const erase = $("erase").checked;
  status("installing", "Starting installation from the preloaded firmware...");
  try {
    const result = await flashFirmware({ session: active, bytes, erase, status, log });
    if (!result.written) throw new Error("Firmware installation was not completed.");
    session = undefined;
    $("download-port").hidden = true;
    status("finished", result.restartError
      ? "Firmware installed, but automatic restart was not confirmed. Turn MeowKit-S3 off and on to start the new firmware."
      : "Firmware installed. A restart was requested. If MeowKit-S3 does not start, turn it off and on.");
  } catch (error) {
    session = undefined;
    // flashFirmware has finished its own finally cleanup before this runs.
    await closeSession(active);
    needPort(`Installation stopped. ${message(error)} Select the download port again before retrying.`, "error");
    log(error);
  }
});

navigator.serial?.addEventListener("disconnect", event => {
  if (!session || (event.port || event.target) !== session.port) return;
  if (flashPhases.has(phase)) {
    log(`USB download port disconnected during ${phase}.`);
    return; // The flasher owns cleanup until its operation finishes.
  }
  void releaseReady("The download connection disconnected. Reconnect MeowKit-S3 and select its port again. For older or unknown firmware, choose the first-upgrade option above.", "error");
});

window.addEventListener("beforeunload", event => {
  if (flashPhases.has(phase)) {
    event.preventDefault();
    event.returnValue = "";
  }
});
window.addEventListener("pagehide", () => {
  controller?.abort();
  if (!flashPhases.has(phase)) void releaseReady("Connection released. Select the download port again to reconnect.");
});

initialize();
