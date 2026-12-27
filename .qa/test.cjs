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
    plus = p.locator("nav").getByRole("button", { name: /^Quick add:/ });
  const shot = async (n) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: ".qa/" + n + width + ".png" });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, n);
    console.log(n);
  };
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.request().method() === "POST" || r.status() >= 400)
      console.log(r.status(), new URL(r.url()).pathname);
  });
  const c = await p.context().newCDPSession(p);
  async function slide(group, choice, name, backtrack = false) {
    let box = await plus.boundingBox();
    const points = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await p.waitForTimeout(400);
    await t("Quick add").waitFor();
    async function move(angle, radius) {
      await c.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: points[0].x - radius * Math.cos(Math.PI * angle),
            y: points[0].y - radius * Math.sin(Math.PI * angle),
          },
        ],
      });
    }
    await move((group + 0.5) / 4, 70);
    await p.waitForTimeout(410);
    if (backtrack) {
      await move(0.5, 12);
      await t("Quick add").waitFor();
      await move(0.375, 76);
      await p.waitForTimeout(410);
    }
    await move(choice, width * 0.34);
    await shot(name);
    await c.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  async function digits(number) {
    for (const digit of number)
      await p.locator("dialog").getByRole("button", { name: digit, exact: true }).tap();
  }
  async function wheel(group, item) {
    await p.getByLabel("Open action wheel").tap();
    for (const name of [group, item]) await p.locator("svg").getByRole("button", { name, exact: true }).tap();
  }
  try {
    await p.goto("http://127.0.0.1:8765/signup");
    await fill("Email", "qa" + crypto.randomUUID() + "@example.com");
    await p.locator("[type=password]").fill(crypto.randomUUID());
    for (let el of await p.locator("[type=checkbox]").all()) await el.check();
    await hit("Create account");
    await fill("Monthly salary", "30000");
    await p.getByLabel("Salary day", { exact: true }).selectOption(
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
    const center = await plus.boundingBox();
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: center.x + center.width / 2, y: center.y + center.height / 2 }],
    });
    await p.waitForTimeout(510);
    await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await t("Quick add").waitFor();
    await p.getByLabel("Cancel", { exact: true }).tap();
    await slide(0, 0.5, "menu", true);
    assert.equal(await p.getByLabel("Credit source").inputValue(), "Freelance");
    await digits("1000.25");
    await hit("Add note");
    await fill("Note", "Project work");
    await hit("Done");
    await shot("credit");
    await hit("Save credit");
    await t("₹10,000.25 left for the month").waitFor();
    await plus.tap();
    await p.locator("svg[aria-label=Actions] [aria-label=Expense]").tap();
    await p.locator("svg[aria-label=Expense] [aria-label=Travel]").tap();
    await p.getByLabel("Expense category").selectOption("travel");
    await digits("500.75");
    await shot("expense");
    await hit("Save expense");
    await hit("Home");
    await t("₹9,499.50 left for the month").waitFor();
    await shot("after");
    await wheel("Habits", "New");
    await t("Add a habit").first().waitFor();
    await shot("habit");
    await hit("Add");
    await p.locator("main").getByText("Water", { exact: true }).waitFor();
    await p.getByRole("button", { name: "Done", exact: true }).tap();
    await t("Water").first().waitFor();
    await slide(2, 0.25, "water");
    await t("Undo").waitFor();
    await hit("Undo");
    await t("Undone.").waitFor();
    await wheel("Habits", "New");
    await hit("My own");
    await fill("Habit name", "Reading");
    await hit("A number");
    await fill("Daily target", "30");
    await fill("Unit", "min");
    await hit("Add habit");
    await p.getByRole("list").getByText("Reading", { exact: true }).waitFor();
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
    await p.keyboard.press("Escape");
    await slide(3, 0.25, "savings");
    await digits("6000");
    await hit("Save savings");
    await p.locator("dialog").waitFor({ state: "hidden" });
    await hit("Home");
    await p.waitForTimeout(350);
    await t("₹8,499.50 left for the month").waitFor();
    await p.getByText(/^₹500\.75 spent today/).waitFor();
    await shot("saved");
    await slide(0, 0.5, "food");
    assert.equal(await p.getByLabel("Expense category").inputValue(), "food_delivery");
    await digits("8500");
    await hit("Save expense");
    await p.locator("dialog").waitFor({ state: "hidden" });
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
    await wheel("Expense", "Food delivery");
    await digits("35");
    await p.goBack();
    await p.locator("svg[aria-label=Expense]").waitFor();
    await shot("switch");
    await p.getByLabel("Switch action").getByText("Credit").tap();
    await p.locator("svg[aria-label=Credit]").waitFor();
    await p.getByLabel("Switch action").getByText("Expense").tap();
    await p.locator("svg[aria-label=Expense] [aria-label=Travel]").tap();
    await p.locator("dialog").getByText("₹35").waitFor();
    await p.getByRole("dialog").getByLabel("Back", { exact: true }).tap();
    await p.goBack();
    await p.locator("svg[aria-label=Actions]").waitFor();
    await p.goBack();
    await p.locator("svg[aria-label=Actions]").waitFor({ state: "hidden" });
    await p.getByText(/Over by ₹1,000\.75/).waitFor();
    await p.getByLabel("Settings and privacy").tap();
    await hit("Configure");
    assert.equal(await p.getByLabel("Water increment").inputValue(), "1");
    assert.equal(await p.getByLabel("Reading increment").inputValue(), "10");
    await fill("Water increment", "2");
    await fill("Reading increment", "15");
    await shot("increments");
    await p.getByLabel("Single tap").selectOption("Credit");
    await p.getByLabel("Move Expense right").tap();
    await shot("layout");
    // Settings save instantly now (no "Save layout" button); wait for the confirmation.
    await p.getByText("Saved ✓").waitFor();
    await p.reload();
    await plus.tap();
    await p.getByLabel("Credit source").waitFor();
    await p.getByRole("dialog").getByLabel("Back", { exact: true }).tap();
    await hit("← Back");
    assert.equal(
      await p.locator("svg[aria-label=Actions] g[role=button]").first().getAttribute("aria-label"),
      "Credit",
    );
    await p.getByLabel("Cancel", { exact: true }).tap();
    await hit("Home");
    await wheel("Habits", "Water");
    await t("Water · 2/8 glasses").waitFor();
    await wheel("Habits", "Reading");
    await t("Reading · 15/30 min").waitFor();
    await p.getByLabel("More glasses").tap();
    await p.getByLabel("Water amount").getByText(/^4\/8/).waitFor();
    await wheel("Credit", "Refund");
    await digits("100.25");
    await hit("Save credit");
    await t("After ₹100.25 in refunds").waitFor();
    await p.getByText(/Over by ₹900\.50/).waitFor();
    await hit("Money");
    await t("Net spent").waitFor();
    await t("₹8,900.50").first().waitFor();
    await p.getByRole("navigation").getByText("Profile").tap();
    await p.getByLabel("Refunds", {exact:true}).selectOption("income");
    await hit("Save changes");
    await t("Your preferences are saved.").waitFor();
    await hit("Home");
    await p.getByText(/Over by ₹900\.50/).waitFor();
    assert.equal(await t("After ₹100.25 in refunds").count(), 0);
    await hit("Money");
    await t("Total spent").waitFor();
    await p.getByRole("navigation").getByText("Profile").tap();
    await hit("View Wrapped and past recaps →");
    await t("This month so far").waitFor();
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
