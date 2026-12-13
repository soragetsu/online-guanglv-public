if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r = 0) {
  r = Math.min(Array.isArray(r) ? r[0] : r, w / 2, h / 2);
  this.moveTo(x + r, y);
  this.arcTo(x + w, y, x + w, y + h, r);
  this.arcTo(x + w, y + h, x, y + h, r);
  this.arcTo(x, y + h, x, y, r);
  this.arcTo(x, y, x + w, y, r);
  this.closePath();
};
const report = (key, data) => fetch("/sample", { method: "POST", body: JSON.stringify({ key, data }) });
report("\u542F\u52A8", [navigator.userAgent, innerWidth, innerHeight]);
window.addEventListener("error", (ev) => report("\u5F02\u5E38", ev.message));
let touches = 0;
document.addEventListener("touchstart", () => touches++);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function test() {
  var _a, _b;
  while (!((_a = window.__guanglvEngine) == null ? void 0 : _a.getCurrentWorldMeta()) || !document.querySelector(".walk-toggle")) await wait(500);
  const e = window.__guanglvEngine, gl = e.renderer.getContext();
  report("\u5C31\u7EEA", [e.getCurrentWorldMeta().id, e.renderPipeline.getQualityTier(), gl.drawingBufferWidth, gl.drawingBufferHeight]);
  await wait(2500);
  for (let i = 0; i < 6; i++) {
    let start = performance.now(), last = start, dt = [];
    while (last - start < 1e4) {
      await new Promise(requestAnimationFrame);
      let now = performance.now();
      dt.push(now - last);
      last = now;
    }
    dt.sort((a, b) => b - a);
    const tail = dt.slice(0, Math.ceil(dt.length * 0.01));
    report("\u91C7\u6837", { i, fps: dt.length * 1e3 / (last - start), low: 1e3 * tail.length / tail.reduce((a, b) => a + b), worst: dt[0], touches, view: [innerWidth, innerHeight], pos: e.getActiveFocusPosition(), menu: (_b = document.querySelector(".walk-toggle")) == null ? void 0 : _b.innerText, visible: document.visibilityState });
    if (i === 0 || i === 2 || i === 4) {
      const btn = document.querySelector(".walk-toggle");
      if (!btn) break;
      if (!document.querySelector(".walk-sheet")) btn.click();
      await wait(400);
      const target = document.querySelectorAll(".walk-sheet button")[i / 2];
      report("\u6E38\u5355", [target == null ? void 0 : target.innerText, target == null ? void 0 : target.getBoundingClientRect().bottom, innerHeight]);
      target == null ? void 0 : target.click();
      await wait(1200);
      report("\u5230\u644A", window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable);
    }
  }
  report("\u5B8C\u6210", touches);
}
test().catch((err) => report("\u5931\u8D25", String(err)));
