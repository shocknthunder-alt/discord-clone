// Per-application audio capture for screen sharing (Windows).
//
//  - sharing a WINDOW  -> only that program's sound (its whole process tree, so a browser's audio
//                         helper process is included);
//  - sharing a SCREEN  -> all system sound EXCEPT this app's own (the friends' voices), so viewers
//                         never hear themselves back.
//
// Uses Windows' "process loopback" (build 20348+ i.e. Windows 11 / recent Win10). Where that isn't available
// (Windows 10) or fails, 1.12.0 first tries OUR OWN classic WASAPI loopback of the default output ("native-all":
// everything the PC plays, voices included — 16-bit 48 kHz stereo converted by Windows), and only then answers
// "loopback" = Chromium's whole-system loopback, which on some PCs can't open the device (NotReadableError).
const { execFile } = require("node:child_process");
const os = require("node:os");

let loopback = null;
try {
  loopback = require("loopback-capture");
} catch (err) {
  console.warn("loopback-capture unavailable, using whole-system audio:", err.message);
}

function isSupported() {
  if (!loopback || process.platform !== "win32") return false;
  return processLoopbackSupported();
}

function processLoopbackSupported() {
  const build = Number(os.release().split(".")[2]);
  return build >= 20348;
}

// user32 GetWindowThreadProcessId through koffi (instant; the PowerShell way below can be blocked by
// antivirus / policy or take seconds, and a failed lookup used to drop to Chromium's loopback).
let user32 = null;
function windowPidNative(hwnd) {
  try {
    if (user32 === null) {
      const koffi = require("koffi");
      const lib = koffi.load("user32.dll");
      user32 = { GetWindowThreadProcessId: lib.func("uint32_t __stdcall GetWindowThreadProcessId(intptr hWnd, _Out_ uint32_t *pid)") };
    }
    if (!user32) return null;
    const out = [0];
    user32.GetWindowThreadProcessId(Number(hwnd), out);
    return out[0] > 0 ? out[0] : null;
  } catch (err) {
    console.warn("appAudio: koffi pid lookup failed:", err && err.message);
    user32 = false;
    return null;
  }
}

// Window source ids look like "window:<HWND>:0"; ask Windows which process owns that window.
function windowProcessId(sourceId) {
  const match = /^window:(\d+):/.exec(sourceId);
  if (!match) return Promise.resolve(null);
  const hwnd = match[1]; // digits only (validated above), safe to embed
  const fast = windowPidNative(hwnd);
  if (fast) return Promise.resolve(fast);
  const script =
    "Add-Type -Namespace W -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);';" +
    `$p=[uint32]0; [void][W.U]::GetWindowThreadProcessId([IntPtr][long]${hwnd}, [ref]$p); $p`;
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 10000, windowsHide: true },
      (err, stdout) => {
        const pid = Number(String(stdout).trim());
        resolve(!err && Number.isInteger(pid) && pid > 0 ? pid : null);
      },
    );
  });
}

let capture = null;

function stop() {
  if (!capture) return;
  try {
    capture.stop();
  } catch {
    // already stopped
  }
  capture = null;
}

/**
 * Starts capturing for the chosen source and streams 16-bit stereo 48 kHz PCM chunks to onChunk.
 * Resolves "native" when running, "loopback" when the caller should use Chromium's system loopback.
 */
/** Our classic loopback of the default output device (works on Windows 10). "native-all" or null. */
function startWholeOutput(onChunk) {
  if (!loopback || process.platform !== "win32") return null;
  try {
    const next = new loopback.LoopbackCapture();
    next.startSystemAudio((chunk) => onChunk(chunk));
    capture = next;
    return "native-all";
  } catch (err) {
    console.warn("appAudio: whole-output loopback failed, using Chromium's loopback:", err && err.message);
    return null;
  }
}

async function start(sourceId, onChunk) {
  stop();
  if (!isSupported()) return startWholeOutput(onChunk) || "loopback";
  // A window: only its program's sound.
  if (!sourceId.startsWith("screen:")) {
    const pid = await windowProcessId(sourceId);
    if (pid && pid !== process.pid) {
      try {
        const next = new loopback.LoopbackCapture();
        next.start(pid, (chunk) => onChunk(chunk));
        capture = next;
        return "native";
      } catch (err) {
        console.warn("appAudio: window capture failed, trying all sound but ours:", err && err.message);
      }
    } else {
      console.warn("appAudio: no process for", sourceId, "- trying all sound but ours");
    }
  }
  // A screen — or a window whose program couldn't be captured: all sound EXCEPT ours (the voices).
  // (2026-12-19) A failed window used to go straight to Chromium's whole-system loopback, which on some
  // PCs can't open the playback device at all (NotReadableError) → a stream with no sound.
  try {
    const next = new loopback.LoopbackCapture();
    next.startSystemAudio((chunk) => onChunk(chunk), process.pid);
    capture = next;
    return "native";
  } catch (err) {
    console.warn("per-app audio capture failed, trying the whole output:", err && err.message);
    return startWholeOutput(onChunk) || "loopback";
  }
}

module.exports = { start, stop };
