// Regression check for "no Save/add button" on short phone screens (27 Dec 2026).
// Needs the app running (built frontend + FastAPI) and an account with at least one Auto/Chai/Biryani expense.
// Start Edge headless with --remote-debugging-port=<port>, then:
//   node .qa/add-screens.mjs <port> http://localhost:8766 <email> <password> .qa   (screenshots land in .qa/*.png, which git ignores)
import { writeFileSync, mkdirSync } from "node:fs";
const [port, base, email, password, shots] = process.argv.slice(2);
mkdirSync(shots, { recursive: true });
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) (pending.get(m.id))(m), pending.delete(m.id); };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const tapSel = async (finder) => {
  const box = await js(`(() => { const el = (${finder})(); if (!el) return null; const r0 = el.getBoundingClientRect(); if (el.closest('main') || r0.bottom > innerHeight || r0.top < 0) el.scrollIntoView({block:"center"}); const r = el.getBoundingClientRect(); return {x: r.x + r.width/2, y: r.y + r.height/2}; })()`);
  if (!box) return false;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y });
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
    await sleep(60);
  }
  return true;
};
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${shots}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + JSON.stringify(detail)}`); };

await send("Page.enable");
// Reduced motion turns off the sheet slide-up (index.css), so positions are measured without racing an animation.
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: base + "/" });
await sleep(2500);
await js(`fetch("/api/auth/login", {method:"POST", credentials:"same-origin", headers:{"content-type":"application/json"}, body: JSON.stringify({email:${JSON.stringify(email)}, password:${JSON.stringify(password)}})}).then(r => r.status)`);
await js(`localStorage.setItem('ct.install-hint-dismissed','1')`);

// width x height: real visible areas, including Chrome with its bars showing
const sizes = [[390, 844], [360, 640], [360, 520], [320, 568], [320, 480]];
for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: base + "/" });
  await sleep(3000);

  // 1. Wheel → Expense → Food delivery → keypad
  await tapSel(`() => document.querySelector('[aria-label^="Quick add"]')`);
  await sleep(1300);
  await tapSel(`() => document.querySelector('[role=button][aria-label="Expense"]')`);
  await sleep(1300);
  await tapSel(`() => document.querySelector('[role=button][aria-label="Food delivery"]')`);
  await sleep(1200);
  const k = await js(`(() => {
    document.getAnimations().forEach((a) => a.finish()); // headless Edge can pause animations; measure the final layout
    const save = [...document.querySelectorAll('button')].find(b => /Save expense/.test(b.innerText));
    const zero = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '0');
    if (!save || !zero) return { found: false };
    const s = save.getBoundingClientRect(), z = zero.getBoundingClientRect();
    return { found: true, vh: innerHeight, saveTop: Math.round(s.top), saveBottom: Math.round(s.bottom), zeroBottom: Math.round(z.bottom) };
  })()`);
  check(`${tag} wheel keypad: Save visible`, k?.found && k.saveBottom <= k.vh && k.saveTop >= 0, k);
  check(`${tag} wheel keypad: 0 key not covered by Save`, k?.found && k.zeroBottom <= k.saveTop + 1, k);
  await shot(`keypad-${tag}`);

  // 2. Classic sheet: edit an expense from Money
  await send("Page.navigate", { url: base + "/money" });
  await sleep(2500);
  await tapSel(`() => [...document.querySelectorAll('main button')].find(b => /₹/.test(b.innerText) && /Auto|Chai|Biryani/.test(b.innerText))`);
  await sleep(1500);
  await js(`new Promise(res => { let last = null, n = 0; const t = setInterval(() => {
    const s = [...document.querySelectorAll('[role=dialog] button')].find(b => /Save/.test(b.innerText));
    const top = s ? Math.round(s.getBoundingClientRect().top) : null;
    if (top !== null && top === last) { clearInterval(t); res(top); } last = top; if (++n > 40) { clearInterval(t); res(null); } }, 150); })`);
  const e = await js(`(() => {
    document.getAnimations().forEach((a) => a.finish()); // headless Edge can pause animations; measure the final layout
    const save = [...document.querySelectorAll('[role=dialog] button')].find(b => /Save/.test(b.innerText));
    if (!save) return { found: false, dialog: !!document.querySelector('[role=dialog]'), path: location.pathname };
    const s = save.getBoundingClientRect();
    return { found: true, vh: innerHeight, saveTop: Math.round(s.top), saveBottom: Math.round(s.bottom) };
  })()`);
  check(`${tag} edit sheet: Save visible`, e?.found && e.saveBottom <= e.vh && e.saveTop >= 0, e);
  await shot(`sheet-${tag}`);
}
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
ws.close();
process.exit(results.every(Boolean) ? 0 : 1);
