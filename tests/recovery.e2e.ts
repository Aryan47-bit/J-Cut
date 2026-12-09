import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("rejects corrupt and unsupported media, backs up and relinks originals", async ({
  page,
}) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create project" }).click();
  const picker = page.getByLabel("Import files");
  for (const f of ["malformed.webm", "unsupported.mkv"]) {
    await picker.setInputFiles("fixtures/generated/" + f);
    await expect(
      page.getByRole("button", { name: "＋ Import media" }),
    ).toBeEnabled();
    await expect(page.locator(".clip")).toHaveCount(0);
    await expect(page.locator("header .status")).not.toHaveText(
      "Saved locally",
    );
  }
  await picker.setInputFiles([
    "fixtures/generated/portrait.webm",
    "fixtures/generated/tone.wav",
  ]);
  await expect(page.locator(".asset")).toHaveCount(2);
  await expect(page.locator(".clip")).toHaveCount(0);
  await expect(page.locator(".asset img")).toHaveCount(2, { timeout: 15000 });
  await page.getByTitle("Append source").first().click();
  await page.getByTitle("Append source").last().click();
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.locator(".clip").last().click();
  await page.getByLabel("Track", { exact: true }).selectOption("3");
  await page.getByLabel("Timeline start (s)").fill("0");
  await page.getByLabel("Timeline start (s)").press("Enter");
  await page.getByText("Text and titles (0)").click();
  await page.getByLabel("Title text").fill("Field notes");
  await page.getByLabel("End (s)", { exact: true }).fill("32");
  await page.getByRole("button", { name: "Add title" }).click();
  await expect(page.locator("code")).toContainText("32.000");
  await page.reload();
  await expect(page.locator("code")).toContainText("32.000");
  await page.locator("a.brand").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back up manifest" }).click();
  mkdirSync(".artifacts", { recursive: true });
  await (await download).saveAs(".artifacts/backup.json");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(0);
  await page.getByText("Restore a project backup").click();
  await page
    .getByLabel("Manifest", { exact: true })
    .setInputFiles(".artifacts/backup.json");
  await page.getByRole("button", { name: "Restore project" }).click();
  await expect(page.getByRole("alert")).toContainText("original file");
  await page
    .getByLabel("Original media")
    .setInputFiles([
      "fixtures/generated/portrait.webm",
      "fixtures/generated/tone.wav",
    ]);
  await page.getByRole("button", { name: "Restore project" }).click();
  await expect(page.locator(".clip")).toHaveCount(2);
  await expect(page.locator("code")).toContainText("32.000");
  await page.getByRole("button", { name: "Export video" }).click();
  await page.getByRole("button", { name: "Download WEBM" }).click();
  await page.getByRole("button", { name: "Cancel render" }).click();
  await expect(
    page.getByRole("button", { name: "Close", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator("code")).toContainText("32.000");
});
