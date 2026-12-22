import test from "node:test";
import assert from "node:assert/strict";
import { mountQRiski, Q_RISKI_VERSION } from "../../src/solutions/riski/riski-app.js";

function createRoot() {
  const root = {
    html: "",
    listener: null,
    dispatched: null,
    set innerHTML(value) { this.html = value; },
    get innerHTML() { return this.html; },
    querySelector(selector) {
      assert.equal(selector, "[data-qri-back]");
      return { addEventListener: (event, callback) => {
        assert.equal(event, "click");
        this.listener = callback;
      }};
    },
    dispatchEvent(event) {
      this.dispatched = event;
      return true;
    }
  };
  return root;
}

test("Q-RISKI V1.01 exposes the expected module version", () => {
  assert.equal(Q_RISKI_VERSION, "1.01");
});

test("mountQRiski renders both AMDEC methods and escapes the user label", () => {
  const root = createRoot();
  mountQRiski(root, { user: { full_name: "<script>alert(1)</script>" } });
  assert.match(root.html, /AMDEC simple/);
  assert.match(root.html, /AMDEC développée/);
  assert.match(root.html, /risque résiduel/);
  assert.doesNotMatch(root.html, /<script>alert\(1\)<\/script>/);
  assert.match(root.html, /&lt;script&gt;/);
});

test("Q-RISKI back control emits the module navigation event", () => {
  const root = createRoot();
  mountQRiski(root);
  assert.equal(typeof root.listener, "function");
  root.listener();
  assert.equal(root.dispatched?.type, "riski:back");
});

test("mountQRiski rejects a missing root", () => {
  assert.throws(() => mountQRiski(null), { name: "TypeError", message: "Q_RISKI_ROOT_REQUIRED" });
});
