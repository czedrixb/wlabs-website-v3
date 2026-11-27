import { test, expect, type Locator } from "@playwright/test";

// WOS-384: Boss Matt's directive — Joseph, Ricky and Sing move from
// Management to Developers, right after Hoon, with new titles. Management
// drops to Matt/Lin/Jaimie/Salve (7 → 4); Developers gains them (8 → 11).
// Total headcount and group count are unchanged (22 members, 5 groups) —
// see site-company.spec.ts for that baseline, unaffected by this change.

// TeamGrid.tsx renders `<h3>{m.name}{m.nameKo && <small>{m.nameKo}</small>}</h3>`
// with no separator, so a member with a Korean name has an h3 whose
// textContent/accessible-name is e.g. "Joseph이강준" — substring-match on
// the Latin name, and read only the first text node for a clean name list.
function memberCard(scope: Locator, name: string): Locator {
  return scope.locator(".member", { hasText: name });
}

async function memberNames(group: Locator): Promise<string[]> {
  return group
    .locator(".member h3")
    .evaluateAll((els) => els.map((el) => el.childNodes[0]?.textContent ?? ""));
}

test.describe("WOS-384: team roster move", () => {
  test("Developers lists Joseph/Ricky/Sing right after Hoon; count is 11", async ({ page }) => {
    await page.goto("/ko/company/team");
    const devGroup = page.locator(".team-group", { has: page.getByText("개발", { exact: true }) });
    await expect(devGroup.locator(".cap.tnum")).toHaveText("11");

    const names = await memberNames(devGroup);
    const hoonIdx = names.indexOf("Hoon");
    expect(hoonIdx).toBeGreaterThanOrEqual(0);
    expect(names.slice(hoonIdx + 1, hoonIdx + 4)).toEqual(["Joseph", "Ricky", "Sing"]);
  });

  test("Management is exactly Matt, Lin, Jaimie, Salve; count is 4", async ({ page }) => {
    await page.goto("/ko/company/team");
    const mgmtGroup = page.locator(".team-group", { has: page.getByText("경영·관리", { exact: true }) });
    await expect(mgmtGroup.locator(".cap.tnum")).toHaveText("4");

    const names = await memberNames(mgmtGroup);
    expect(names).toEqual(["Matt", "Lin", "Jaimie", "Salve"]);
  });

  test("KO view shows the new Korean titles", async ({ page }) => {
    await page.goto("/ko/company/team");
    const panel = page.locator(".team-panel");

    const cases: [string, string][] = [
      ["Joseph", "풀스택 리드 개발책임"],
      ["Ricky", "풀스택 개발자"],
      ["Sing", "AI 엔지니어"],
    ];
    for (const [name, title] of cases) {
      const card = memberCard(panel, name);
      await expect(card).toContainText(title);
      await expect(card).toHaveClass(/has-av/);
    }
  });

  test("EN view shows the new English titles", async ({ page }) => {
    await page.goto("/en/company/team");
    const panel = page.locator(".team-panel");

    const cases: [string, string][] = [
      ["Joseph", "Lead Full-Stack Developer"],
      ["Ricky", "Full-Stack Developer"],
      ["Sing", "AI Engineer"],
    ];
    for (const [name, title] of cases) {
      const card = memberCard(panel, name);
      await expect(card).toContainText(title);
    }

    const devGroup = page.locator(".team-group", { has: page.getByText("Developers", { exact: true }) });
    await expect(devGroup.locator(".cap.tnum")).toHaveText("11");
    const mgmtGroup = page.locator(".team-group", { has: page.getByText("Management", { exact: true }) });
    await expect(mgmtGroup.locator(".cap.tnum")).toHaveText("4");
  });

  test("photos still load for all three movers; panel total unchanged", async ({ page }) => {
    await page.goto("/ko/company/team");
    const panel = page.locator(".team-panel");

    for (const name of ["Joseph", "Ricky", "Sing"]) {
      const card = memberCard(panel, name);
      const img = card.locator("img");
      await card.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true);
    }

    await expect(page.locator(".team-group")).toHaveCount(5);
    await expect(page.locator(".team-panel .row-between .cap")).toHaveText("22명");
  });
});
