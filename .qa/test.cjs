const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  const width = Number(process.argv[2] || 360);
  const p = await b.newPage({
    viewport: { width, height: width === 320 ? 568 : 800 },
    isMobile: true,
    hasTouch: true,
    timezoneId: "Asia/Kolkata",
  });
  p.setDefaultTimeout(8000);
  const t = (x) => p.getByText(x, { exact: true }),
    hit = (x) => t(x).first().tap(),
    fill = (x, v) => p.getByLabel(x).first().fill(v),
    plus = p
      .locator("nav")
      .getByRole("button", { name: "Add expense", exact: true });
  const shot = async (n) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: ".qa/" + n + width + ".png" });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
      n,
    );
    console.log(n);
  };
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.request().method() === "POST" || r.status() >= 400)
      console.log(r.status(), new URL(r.url()).pathname);
  });
  const c = await p.context().newCDPSession(p);
  async function hold() {
    let box = await plus.boundingBox();
    const points = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await p.waitForTimeout(650);
    await c.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await t("Quick add").waitFor();
    assert.equal(await p.locator("#amount").count(), 0);
  }
  try {
    await p.goto("http://127.0.0.1:8765/signup");
    await fill("Email", "qa" + crypto.randomUUID() + "@example.com");
    await p.locator("[type=password]").fill(crypto.randomUUID());
    for (let el of await p.locator("[type=checkbox]").all()) await el.check();
    await hit("Create account");
    await fill("Monthly salary", "30000");
    await p
      .getByLabel("Salary day", { exact: true })
      .selectOption(
        Number(
          new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            timeZone: "Asia/Kolkata",
          }).format(new Date()),
        ) === 1
          ? "15"
          : "1",
      );
    await hit("Continue");
    await fill("PG rent", "10000");
    await hit("Continue");
    await fill("Monthly savings", "5000");
    await hit("Continue");
    if (width === 320) {
      await hit("I know how much I’ve spent");
      await fill("Total spent since", "6000");
    } else {
      await hit("I know what’s left to spend");
      await fill("Available balance", "9000");
    }
    await shot("opening");
    await hit("Start my month");
    await plus.waitFor();
    await t("₹9,000 left for the month").waitFor();
    await shot("home");
    await hold();
    await shot("menu");
    await hit("Money you received");
    await fill("Amount received", "1000.25");
    await shot("credit");
    await hit("Add credit");
    await t("Credit saved.").waitFor();
    await plus.tap();
    await p.locator("#amount").fill("500.75");
    await p.locator("fieldset button").first().tap();
    await shot("expense");
    await p.locator("form:has(#amount) button[type=submit]").tap();
    await p.locator("#amount").waitFor({ state: "hidden" });
    await hit("Home");
    await t("₹9,499.50 left for the month").waitFor();
    await shot("after");
    await hold();
    await hit("Start tracking a routine");
    await t("Add a habit").first().waitFor();
    await shot("habit");
    await hit("Add");
    await p.locator("main").getByText("Water", { exact: true }).waitFor();
    await p.getByRole("button", { name: "Done", exact: true }).tap();
    await t("Water").first().waitFor();
    await hold();
    await hit("Start tracking a routine");
    await p.getByRole("button", { name: "Done", exact: true }).tap();
    await hit("Money");
    await hit("Plan");
    await shot("plan");
    await hit("+ New goal");
    await fill("Goal name", "Test trip");
    await fill("Target amount", "20000");
    await hit("Create goal");
    await p.getByRole("button", { name: /Test trip/ }).tap();
    await fill("Amount", "14499.51");
    await hit("Add to goal");
    await p.getByText(/Only ₹14499\.50 is available to save/).waitFor();
    await shot("reject");
    await fill("Amount", "6000");
    await hit("Add to goal");
    await p.locator("[role=dialog]").waitFor({ state: "hidden" });
    await hit("Home");
    await p.waitForTimeout(350);
    await t("₹8,499.50 left for the month").waitFor();
    await p.getByText(/^₹500\.75 spent today/).waitFor();
    await shot("saved");
    await p.getByLabel("More add options").tap();
    await hit("Money you spent");
    await p.locator("#amount").fill("8500");
    await p.locator("fieldset button").first().tap();
    await p.locator("form:has(#amount) button[type=submit]").tap();
    await p.locator("#amount").waitFor({ state: "hidden" });
    await p.waitForTimeout(350);
    await p.reload();
    await plus.waitFor();
    await p.getByText(/Over by ₹0\.50/).waitFor();
    await shot("deficit");
    await hit("Money");
    await hit("Plan");
    await p.getByRole("button", { name: /Test trip/ }).tap();
    await fill("Amount", "0.01");
    await hit("Add to goal");
    await p.getByText(/Only ₹0\.00 is available/).waitFor();
    await p.keyboard.press("Escape");
    await hit("Credits");
    p.once("dialog", (d) => d.accept());
    await hit("Remove");
    await t("Credit removed.").waitFor();
    await hit("Home");
    await p.getByText(/Over by ₹1,000\.75/).waitFor();
    await shot("removed");
    assert.deepEqual(errors, []);
    console.log("PASS", width);
  } catch (e) {
    console.log(String(e).slice(0, 500), await p.locator("body").innerText());
    await shot("fail");
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
