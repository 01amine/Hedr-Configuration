import { exec, spaces } from "herdr";

// One simulator pane per tab. Mod panes aren't listed anywhere and `run` returns
// nothing, so the CLI is used: `pane.split` prints the new pane's id.
const KEY = "sim.panes";
const cli = (...args) => exec("sh", ["-c", 'exec "$HOME/.local/bin/herdr-app" do "$@"', "sh", ...args]);
let busy = false;

// Opens the pane "right" of or "down" from the focused one; the same direction
// again closes it, the other direction moves it.
export async function toggleSimPane(direction) {
  if (busy) return;
  busy = true;
  try {
    const tab = spaces().find((s) => s.active)?.tabs.find((t) => t.active)?.id;
    if (!tab) return;
    const open = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const was = open[tab];
    delete open[tab];
    // Fails when the pane was already closed by hand (⌘⇧W): then open a new one.
    const closed = was ? (await cli("pane.close", "--pane", was.id)).code === 0 : false;
    if (!closed || was.direction !== direction) {
      const r = await cli("pane.split", "--direction", direction, "--mod", "herdr-sim");
      if (r.code === 0) open[tab] = { id: JSON.parse(r.stdout).pane, direction };
      else console.log(`simulator pane: ${r.stderr || r.stdout}`);
    }
    localStorage.setItem(KEY, JSON.stringify(open));
  } finally {
    busy = false;
  }
}

// A second device beside the first pane (opening that one too if there is none),
// so the terminal keeps its width. The same command again closes only the second.
export async function toggleSecondSimPane() {
  if (busy) return;
  busy = true;
  try {
    const tab = spaces().find((s) => s.active)?.tabs.find((t) => t.active)?.id;
    if (!tab) return;
    const open = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const key = `${tab}:second`;
    const was = open[key];
    delete open[key];
    if (!was || (await cli("pane.close", "--pane", was.id)).code !== 0) {
      const beside = (id) => cli("pane.split", JSON.stringify({ pane: id, direction: "right", mod: "herdr-sim", props: { second: true } }));
      let r = open[tab] ? await beside(open[tab].id) : null;
      if (r?.code !== 0) {
        const first = await cli("pane.split", "--direction", "right", "--mod", "herdr-sim");
        if (first.code === 0) {
          open[tab] = { id: JSON.parse(first.stdout).pane, direction: "right" };
          r = await beside(open[tab].id);
        } else r = first;
      }
      if (r.code === 0) open[key] = { id: JSON.parse(r.stdout).pane };
      else console.log(`second simulator pane: ${r.stderr || r.stdout}`);
    }
    localStorage.setItem(KEY, JSON.stringify(open));
  } finally {
    busy = false;
  }
}

// Every booted iOS simulator and running Android emulator. Real devices are left alone.
export async function shutdownSimulators() {
  const r = await exec("sh", ["-c", `xcrun simctl shutdown all
sdk="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
for s in $("$sdk/platform-tools/adb" devices | awk '/^emulator-/ {print $1}'); do "$sdk/platform-tools/adb" -s "$s" emu kill; done`]);
  if (r.code !== 0) console.log(`shut down simulators: ${r.stderr || r.stdout}`);
}
