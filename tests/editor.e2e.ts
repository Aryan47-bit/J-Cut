import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
test("imports two sources, reviews a split, restores and independently decodes export", async ({
  page,
}) => {
  page.on("pageerror", console.error);
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create project" }).click();
  const file = page.getByLabel("Import files");
  await file.setInputFiles("fixtures/generated/clock.webm");
  await expect(page.locator(".asset")).toHaveCount(1);
  await expect(page.locator(".clip")).toHaveCount(0);
  await page.getByTitle("Append source").first().click();
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.getByLabel("Source out (s)").fill("2");
  await page.getByLabel("Source out (s)").press("Enter");
  await expect(page.locator("code")).toContainText("2.000");
  await file.setInputFiles("fixtures/generated/portrait.webm");
  await expect(page.locator(".asset")).toHaveCount(2);
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.getByTitle("Append source").last().click();
  await expect(page.locator(".clip")).toHaveCount(3);
  await page.locator(".clip").first().click();
  await page.getByLabel("Editing request").fill("split at 1 s");
  await page.getByRole("button", { name: "Review edit" }).click();
  await expect(page.locator(".clip")).toHaveCount(5);
  await page.getByRole("button", { name: "Apply edit" }).click();
  await expect(page.getByRole("button", { name: "Apply edit" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".clip")).toHaveCount(3);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.locator(".clip")).toHaveCount(5);
  await page.reload();
  await expect(page.locator(".clip")).toHaveCount(5);
  await page.getByRole("button", { name: "Export video" }).click();
  console.log("Available:", await page.getByRole("dialog").innerText());
  const hasMP4 = await page
    .getByRole("button", { name: "Download MP4" })
    .count();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download WEBM" }).click();
  mkdirSync(".artifacts", { recursive: true });
  await (await download).saveAs(".artifacts/sequence.webm");
  console.log(
    execFileSync(process.execPath, ["scripts/verify-export.mjs"], {
      encoding: "utf8",
    }),
  );
  if (hasMP4) {
    await page.getByRole("button", { name: "Export video" }).click();
    const mp4 = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download MP4" }).click();
    await (await mp4).saveAs(".artifacts/sequence.mp4");
    console.log(
      execFileSync(
        process.execPath,
        ["scripts/verify-export.mjs", ".artifacts/sequence.mp4"],
        { encoding: "utf8" },
      ),
    );
  }
});
