import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

// Serve the production export inside a fresh browser context with no network access.
const root = path.resolve("dist/web-smoke");
const origin = "https://breathly.test";
const errors = [];
async function localContext(browser) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
  context.setDefaultTimeout(10000);
  context.on("page", (page) => page.on("pageerror", (e) => errors.push(e.message)));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const file = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
    if (url.origin !== origin || !file.startsWith(root + path.sep)) return route.abort();
    return route.fulfill({ path: file });
  });
  return context;
}

async function checkSharedSettings(context) {
  const first = await context.newPage();
  const stale = await context.newPage();
  // Simulate a suspended tab where no storage events have arrived yet.
  await stale.addInitScript(() =>
    window.addEventListener("storage", (event) => event.stopImmediatePropagation()),
  );
  const read = () => first.evaluate(() => JSON.parse(localStorage.getItem("settings-storage")));
  const home = async (page) => {
    await page.goto(origin);
    await page.getByTestId("home.pattern").waitFor();
  };
  const create = async (page, name) => {
    await page.getByTestId("home.pattern").click();
    await page.getByTestId("settings.custom-pattern").click();
    await page.getByTestId("settings.pattern.name").fill(name);
    await page.getByTestId("settings.pattern.save").click();
    await page.getByTestId("settings.patterns.screen").getByText(name, { exact: true }).waitFor();
  };
  await Promise.all([home(first), home(stale)]);
  await create(first, "Morning");
  await home(first);
  assert.equal(await stale.getByTestId("home.pattern").innerText(), "Square");
  await stale.getByTestId("home.timer").selectOption("90000");
  await first.waitForFunction(
    () => document.querySelector('[data-testid="home.timer"]')?.value === "90000",
  );
  assert.equal((await read()).state.customPatterns[0].name, "Morning");

  // A failed preference stays local while another tab saves an unrelated change.
  await first.evaluate(() => {
    window.restoreStorage = Object.getOwnPropertyDescriptor(Storage.prototype, "setItem");
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await first.getByTestId("home.sound").selectOption("maya");
  await first.getByTestId("settings.retry-storage").waitFor();
  const canLeave = () =>
    first.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
  assert.equal(await canLeave(), false);
  await stale.getByTestId("home.timer").selectOption("120000");
  await first.waitForFunction(
    () => document.querySelector('[data-testid="home.timer"]')?.value === "120000",
  );
  assert.equal(await first.getByTestId("home.sound").inputValue(), "maya");
  await first.evaluate(() => {
    Object.defineProperty(Storage.prototype, "setItem", window.restoreStorage);
  });
  await first.getByTestId("settings.retry-storage").click();
  await first.getByTestId("settings.retry-storage").waitFor({ state: "hidden" });
  assert.equal(await canLeave(), true);
  assert.equal((await read()).state.guidedBreathingVoice, "maya");
  assert.equal((await read()).state.timeLimit, 120000);

  await Promise.all([create(first, "Evening"), create(stale, "Afternoon")]);
  assert.deepEqual((await read()).state.customPatterns.map((p) => p.name).sort(), [
    "Afternoon",
    "Evening",
    "Morning",
  ]);

  // A stale edit must stay in the editor without replacing the other tab's save.
  const edit = async (page, name) => {
    await home(page);
    await page.getByTestId("home.pattern").click();
    await page.getByTestId("settings.patterns.edit").click();
    await page
      .getByTestId("settings.patterns.screen")
      .getByText("Morning", { exact: true })
      .click();
    await page.getByTestId("settings.pattern.name").fill(name);
  };
  await Promise.all([edit(first, "Sunrise"), edit(stale, "Dawn")]);
  await stale.getByTestId("settings.pattern.save").click();
  await stale.getByTestId("settings.patterns.screen").getByText("Dawn", { exact: true }).waitFor();
  await first.getByTestId("settings.pattern.save").click();
  await first.getByText(/changed in another tab/).waitFor();
  assert.equal(await first.getByTestId("settings.pattern.name").inputValue(), "Sunrise");
  assert.equal((await read()).state.customPatterns.at(-1).name, "Dawn");

  // An old build may still be open when a new one changes the disk format.
  await home(stale);
  const future = { version: 5, state: { customPatterns: [] } };
  await first.evaluate(
    (value) => localStorage.setItem("settings-storage", JSON.stringify(value)),
    future,
  );
  await stale.getByTestId("home.timer").selectOption("0");
  await stale.getByTestId("settings.retry-storage").waitFor();
  assert.equal(await stale.getByTestId("home.customize").isDisabled(), true);
  assert.deepEqual(await read(), future);
  await context.close();
}

async function checkDeniedStorage(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    const denied = () => {
      throw new DOMException("Storage denied", "SecurityError");
    };
    Object.defineProperty(navigator, "locks", { value: { request: async () => denied() } });
    Object.defineProperty(window, "localStorage", { get: denied });
  });
  await page.goto(origin);
  await page.getByTestId("settings.retry-storage").waitFor();
  assert.equal(await page.getByTestId("home.customize").isDisabled(), true);
  await page.getByTestId("home.start-session").click();
  await page.getByTestId("exercise.running").waitFor();
  await context.close();
}

const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  await checkDeniedStorage(await localContext(browser));
  await checkSharedSettings(await localContext(browser));
  const page = await (await localContext(browser)).newPage();
  // Browsers can deny the wake lock. Pausing must still be safe in that case.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "wakeLock", {
      value: { request: () => Promise.reject(new Error("Wake lock denied")) },
    });
  });
  const byId = (name) => page.getByTestId(name);
  // The timer changes optimistically before the browser grants the write lock.
  const timerSaved = (milliseconds) =>
    page.waitForFunction(
      (value) => JSON.parse(localStorage.getItem("settings-storage"))?.state.timeLimit === value,
      milliseconds,
    );
  await page.clock.install();
  await page.goto(origin);
  await byId("home.customize").click();
  await page.getByRole("button", { name: "Pattern Square", exact: true }).waitFor();
  await byId("settings.timer.decrease").click();
  assert.equal(await byId("settings.timer.value").innerText(), "1.5 min");
  await timerSaved(90000);
  await page.reload();
  assert.equal(await byId("home.timer").inputValue(), "90000");
  await byId("home.start-session").click();
  await byId("exercise.running").waitFor();
  await byId("exercise.pause").click();
  await byId("exercise.paused").waitFor();
  await byId("exercise.resume").click();
  await byId("exercise.running").waitFor();
  await byId("exercise.pause").click();
  await byId("exercise.close").click();
  await byId("home.customize").click();
  assert.equal(await byId("settings.timer.value").innerText(), "1.5 min");
  await page.goto(origin + "/?pattern=extended-exhale");
  await page.getByRole("button", { name: "Extended Exhale, choose pattern" }).waitFor();
  await byId("home.sound").selectOption("disabled");
  await byId("home.start-session").click();
  await byId("exercise.running").waitFor();
  await page.clock.fastForward(65000);
  await byId("exercise.running").waitFor();
  await page.clock.fastForward(30000);
  await byId("exercise.complete").waitFor();
  await byId("exercise.close").click();

  await byId("home.timer").selectOption("0");
  await timerSaved(0);
  await page.reload();
  assert.equal(await byId("home.timer").inputValue(), "0");
  assert.equal(await byId("home.pattern").innerText(), "Extended Exhale");
  await byId("home.start-session").click();
  await byId("exercise.running").waitFor();
  await page.clock.fastForward(3700000);
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="exercise.timer"]')?.textContent.includes("61:"),
  );
  await byId("exercise.pause").click();
  await byId("exercise.close").click();

  // Voice control uses the name on the button. The times are its description.
  await byId("home.pattern").click();
  const row = page.getByRole("button", { name: "Extended Exhale", exact: true, pressed: true });
  const description = await row.getAttribute("aria-describedby");
  assert.equal(
    await page.locator("#" + description).textContent(),
    "Inhale 4 seconds, Exhale 6 seconds",
  );
  await row.click();

  // A missing recording should allow the user to continue in silence.
  await page.route(/\.mp3$/, (route) => route.abort());
  await byId("home.sound").selectOption("maya");
  await byId("home.start-session").click();
  await byId("exercise.silent").click();
  await byId("exercise.running").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Web pattern links, timing, storage, no limit, pause, resume and silent fallback passed.",
  );
} finally {
  await browser.close();
}
