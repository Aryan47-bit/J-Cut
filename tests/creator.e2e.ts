import { test, expect } from "@playwright/test";

test("navigates landing, templates, settings and applies creator features", async ({
  page,
}) => {
  page.on("pageerror", console.error);
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Edit video");
  await page.getByRole("link", { name: "Templates", exact: true }).click();
  await expect(page.locator("h1")).toContainText("preset layout");
  await page.getByRole("button", { name: "Use template" }).first().click();

  await expect(page).toHaveURL(/\/editor\//);
  await expect(page.locator(".marker-dot")).toHaveCount(1);

  const file = page.getByLabel("Import files");
  await file.setInputFiles("fixtures/generated/clock.webm");
  await expect(page.locator(".asset")).toHaveCount(1);
  await expect(page.locator(".clip")).toHaveCount(0);
  await page.getByTitle("Append source").first().click();
  await expect(page.locator(".clip")).toHaveCount(2);

  await page.locator(".clip").first().click();
  await page.getByLabel("Editing request").fill("make this cinematic");
  await page.getByRole("button", { name: "Review edit" }).click();
  await page.getByRole("button", { name: "Apply edit" }).click();
  await expect(page.getByText("Color grading (cinematic)")).toBeVisible();

  await page.getByLabel("Editing request").fill("zoom in at 0.5 s");
  await page.getByRole("button", { name: "Review edit" }).click();
  await page.getByRole("button", { name: "Apply edit" }).click();
  await expect(page.getByText("Keyframes (2)")).toBeVisible();

  await page.getByLabel("Editing request").fill("split at 4 s");
  await page.getByRole("button", { name: "Review edit" }).click();
  await page.getByRole("button", { name: "Apply edit" }).click();
  await expect(page.locator(".clip")).toHaveCount(4);

  await page.locator(".clip").first().click();
  await page
    .getByLabel("Editing request")
    .fill("add dissolve transition 0.5 s");
  await page.getByRole("button", { name: "Review edit" }).click();
  await page.getByRole("button", { name: "Apply edit" }).click();
  await expect(page.getByText("Transition (dissolve)")).toBeVisible();
  await expect(page.getByText("AI edit history (4)")).toBeVisible();

  await page.getByRole("button", { name: "Guides" }).click();
  await expect(page.locator(".guides")).toBeVisible();
});
