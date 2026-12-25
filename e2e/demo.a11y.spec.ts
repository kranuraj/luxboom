import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Automated accessibility scan (WCAG 2.1 A and AA) of every page in the demo build.
const PAGES = ["/", "/?tab=breakout", "/?tab=dot", "/?tab=rt", "/?tab=scan", "/?tab=watch", "/?tab=themes", "/?tab=rs", "/login", "/login?ended=1", "/terms", "/privacy", "/help", "/admin", "/profile", "/no-such-page"];

for (const path of PAGES) {
  test(`no WCAG A/AA violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = violations.map((v) => `${v.impact} ${v.id}: ${v.help}\n  ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join("\n  ")}`);
    expect(summary, summary.join("\n")).toEqual([]);
  });
}
