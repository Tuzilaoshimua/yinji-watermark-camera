import { expect, test } from "@playwright/test";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEMPLATES } from "../src/templates";
import type { WatermarkFieldKey } from "../src/types";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demoImagePath = path.join(projectRoot, "src", "assets", "demo-city.jpg");
const artifactsDir = path.join(projectRoot, "artifacts");

function readJpegSize(buffer: Buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("No JPEG size marker found");
}

function readPngSize(buffer: Buffer) {
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-skip-clear")) localStorage.clear();
  });
});

test("edits editable fields, switches templates and moves the watermark layer", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");
  const canvas = page.getByTestId("photo-canvas");
  await expect(canvas).toBeVisible();
  await expect(page.getByTestId("title-input")).toHaveClass(/text-input/);
  await expect(page.getByTestId("title-input")).toHaveValue("晚风经过这座城市");
  await expect(page.locator(".input-textarea")).toHaveCount(0);
  await expect(page.locator(".header-flow")).toHaveCount(0);
  await expect(page.locator(".font-sample")).toHaveCount(0);
  const before = await canvas.evaluate((element) =>
    (element as HTMLCanvasElement).toDataURL(),
  );

  await page.getByTestId("title-input").fill("雨后穿过人民广场");
  await page.getByTestId("eyebrow-input").fill("AFTER RAIN");
  await page.getByTestId("date-input").fill("2026-08-18");
  await page.getByTestId("time-input").fill("18:45");
  await page.getByTestId("location-input").fill("上海市 · 人民广场");
  await page.getByTestId("weather-input").fill("雨后 22°C");
  await page.locator('[data-template="city"]').click();
  await expect(page.locator('[data-template="city"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await expect
    .poll(() =>
      canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL()),
    )
    .not.toBe(before);

  const rect = await canvas.boundingBox();
  expect(rect).not.toBeNull();
  if (!rect) return;
  await page.mouse.move(rect.x + rect.width * 0.18, rect.y + rect.height * 0.83);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.47, rect.y + rect.height * 0.45, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(page.getByTestId("moved-badge")).toBeVisible();

  await page.mouse.dblclick(
    rect.x + rect.width * 0.48,
    rect.y + rect.height * 0.48,
  );
  await expect(page.getByTestId("moved-badge")).toBeHidden();
  expect(errors).toEqual([]);
});

test("fills a default scene title when restoring an empty saved title", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("title-input")).toBeVisible();
  await page.evaluate(() => {
    const key = "yinji-watermark-project-v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.content = { ...(saved.content ?? {}), title: "" };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.getByTestId("title-input")).toHaveValue("晚风经过这座城市");
});

test("keeps larger template thumbnails inside an internal scroll frame", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("photo-canvas")).toBeVisible();
  await expect(page.locator(".left-panel .template-card")).toHaveCount(13);
  const frame = page.getByTestId("template-frame");
  const frameMetrics = await frame.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    overflowY: getComputedStyle(element).overflowY,
  }));
  expect(frameMetrics.overflowY).toBe("auto");
  expect(frameMetrics.clientHeight).toBeLessThanOrEqual(230);
  expect(frameMetrics.scrollHeight).toBeGreaterThan(frameMetrics.clientHeight + 20);
  expect(frameMetrics.scrollWidth).toBeLessThanOrEqual(frameMetrics.clientWidth + 1);

  const thumbnail = await page
    .locator(".left-panel .template-art")
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
  expect(thumbnail.width).toBeGreaterThanOrEqual(100);
  expect(thumbnail.height).toBeGreaterThanOrEqual(70);

  const horizontalBounds = await frame.evaluate((element) => {
    const frameRect = element.getBoundingClientRect();
    return Array.from(element.querySelectorAll(".template-card")).every((card) => {
      const cardRect = card.getBoundingClientRect();
      return (
        cardRect.left >= frameRect.left - 1 &&
        cardRect.right <= frameRect.right + 1
      );
    });
  });
  expect(horizontalBounds).toBe(true);

  const leftMetrics = await page
    .locator(".left-panel .panel-scroll")
    .evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      overflowY: getComputedStyle(element).overflowY,
    }));
  expect(leftMetrics.overflowY).toBe("auto");
  expect(leftMetrics.scrollHeight).toBeLessThanOrEqual(
    leftMetrics.clientHeight + 1,
  );
  await page.screenshot({
    path: path.join(artifactsDir, "desktop-compact.png"),
  });
});

test("customizes per-field fonts and colors, panel color, paper texture and custom fields", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.getByTestId("photo-canvas");
  await expect(canvas).toBeVisible();
  const snapshot = () =>
    canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());

  await expect(page.getByTestId("font-select")).toHaveCount(0);
  const fieldKeys = ["eyebrow", "title", "date", "time", "location", "weather"];
  for (const key of fieldKeys) {
    await expect(page.getByTestId("field-style-" + key)).toBeVisible();
    await expect(page.getByTestId("field-style-panel-" + key)).toHaveCount(0);
  }

  const initial = await snapshot();
  await page.getByTestId("field-style-title").click();
  await expect(page.getByTestId("field-style-panel-title")).toBeVisible();
  const titleFont = page.getByTestId("field-font-title");
  await expect(titleFont).toHaveValue("hei");
  await titleFont.selectOption("kai");
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-font",
    "kai",
  );
  await expect.poll(snapshot).not.toBe(initial);
  await page.screenshot({
    path: path.join(artifactsDir, "field-style-panel.png"),
  });
  await expect(page.locator(".font-sample")).toHaveCount(0);

  const afterFont = await snapshot();
  await page
    .getByTestId("field-style-panel-title")
    .getByRole("button", { name: "场景标题使用颜色 #FF7A59" })
    .click();
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-color",
    "#FF7A59",
  );
  await expect.poll(snapshot).not.toBe(afterFont);

  const afterSwatch = await snapshot();
  await page.getByTestId("field-color-title").fill("#00c2ff");
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-color",
    "#00c2ff",
  );
  await expect.poll(snapshot).not.toBe(afterSwatch);

  await page.getByTestId("field-style-eyebrow").click();
  await expect(page.getByTestId("field-style-panel-eyebrow")).toBeVisible();
  await expect(page.getByTestId("field-style-panel-title")).toHaveCount(0);
  await expect(page.getByTestId("field-font-eyebrow")).toHaveValue("display");
  await expect(page.getByTestId("field-style-eyebrow")).toHaveAttribute(
    "data-color",
    "#FFB547",
  );
  const titlePreset = await snapshot();
  await page.getByTestId("field-font-eyebrow").selectOption("serif");
  await expect(page.getByTestId("field-style-eyebrow")).toHaveAttribute(
    "data-font",
    "serif",
  );
  await expect.poll(snapshot).not.toBe(titlePreset);
  await page.getByTestId("field-style-eyebrow").click();
  await expect(page.getByTestId("field-style-panel-eyebrow")).toHaveCount(0);

  await page.locator('[data-template="postcard"]').click();
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-font",
    "serif",
  );
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-color",
    "#2A2622",
  );
  await expect(page.getByTestId("field-style-time")).toHaveAttribute(
    "data-font",
    "display",
  );
  await expect(page.getByTestId("field-style-time")).toHaveAttribute(
    "data-color",
    "#8A4F35",
  );
  await expect(page.getByTestId("field-style-location")).toHaveAttribute(
    "data-font",
    "kai",
  );

  const beforePanelColor = await snapshot();
  await page.getByTestId("panel-color-input").fill("#f4f6f5");
  await expect.poll(snapshot).not.toBe(beforePanelColor);
  await expect(page.locator(".control-group code", { hasText: "#F4F6F5" })).toBeVisible();

  const textureSwitch = page.getByRole("switch", { name: "纸质纹理" });
  await expect(textureSwitch).toHaveAttribute("aria-checked", "true");
  const beforeTexture = await snapshot();
  await textureSwitch.click();
  await expect(textureSwitch).toHaveAttribute("aria-checked", "false");
  await expect.poll(snapshot).not.toBe(beforeTexture);

  await page.getByTestId("custom-add").click();
  const beforeCustomField = await snapshot();
  await page.getByTestId("custom-label-0").fill("班组");
  await page.getByTestId("custom-value-0").fill("巡检一组");
  await expect.poll(snapshot).not.toBe(beforeCustomField);
  const customLabelStyle = page.getByTestId("field-style-custom-label-0");
  const customValueStyle = page.getByTestId("field-style-custom-value-0");
  await expect(customLabelStyle).toHaveAttribute("data-font", "serif");
  await expect(customLabelStyle).toHaveAttribute("data-color", "#4E443A");
  await expect(customValueStyle).toHaveAttribute("data-font", "serif");

  const beforeLabelStyle = await snapshot();
  await customLabelStyle.click();
  await page.getByTestId("field-font-custom-label-0").selectOption("kai");
  await expect.poll(snapshot).not.toBe(beforeLabelStyle);
  await expect(customLabelStyle).toHaveAttribute("data-font", "kai");
  await expect(customValueStyle).toHaveAttribute("data-font", "serif");
  const beforeLabelColor = await snapshot();
  await page.getByTestId("field-color-custom-label-0").fill("#c0392b");
  await expect.poll(snapshot).not.toBe(beforeLabelColor);
  await expect(customLabelStyle).toHaveAttribute("data-color", "#c0392b");
  await expect(customValueStyle).toHaveAttribute("data-color", "#4E443A");

  const beforeValueFont = await snapshot();
  await customValueStyle.click();
  await page.getByTestId("field-font-custom-value-0").selectOption("display");
  await expect.poll(snapshot).not.toBe(beforeValueFont);
  await expect(customValueStyle).toHaveAttribute("data-font", "display");
  await page.getByTestId("custom-remove-0").click();
  await expect(page.getByTestId("custom-label-0")).toHaveCount(0);
});

test("applies each template's preset fonts and colors to every watermark field", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByTestId("photo-canvas")).toBeVisible();
  await page.getByTestId("custom-add").click();
  await page.getByTestId("custom-label-0").fill("班组");
  await page.getByTestId("custom-value-0").fill("巡检一组");
  for (const template of TEMPLATES) {
    await page.locator(`[data-template="${template.id}"]`).click();
    await expect(page.locator(`[data-template="${template.id}"]`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    for (const key of Object.keys(template.defaultFieldStyles) as WatermarkFieldKey[]) {
      const expected = template.defaultFieldStyles[key];
      if (key === "custom") {
        for (const customPart of ["custom-label-0", "custom-value-0"]) {
          const customButton = page.getByTestId("field-style-" + customPart);
          await expect(customButton).toHaveAttribute("data-font", expected.fontId);
          await expect(customButton).toHaveAttribute("data-color", expected.color);
        }
      } else {
        const button = page.getByTestId("field-style-" + key);
        await expect(button).toHaveAttribute("data-font", expected.fontId);
        await expect(button).toHaveAttribute("data-color", expected.color);
      }
    }
  }
  expect(errors).toEqual([]);
});

test("migrates a saved project from the old global font setting", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("photo-canvas")).toBeVisible();
  await page.evaluate(() => {
    const key = "yinji-watermark-project-v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    delete saved.style.fieldStyles;
    saved.style.fontId = "kai";
    saved.content.customFields = [
      { id: "legacy-1", label: "班组", value: "巡检一组" },
    ];
    localStorage.setItem(key, JSON.stringify(saved));
    sessionStorage.setItem("e2e-skip-clear", "1");
  });
  await page.reload();
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-font",
    "kai",
  );
  await expect(page.getByTestId("field-style-title")).toHaveAttribute(
    "data-color",
    "#FFFFFF",
  );
  await expect(page.getByTestId("field-style-eyebrow")).toHaveAttribute(
    "data-font",
    "kai",
  );
  await expect(page.getByTestId("field-style-eyebrow")).toHaveAttribute(
    "data-color",
    "#FFB547",
  );
  await expect(page.getByTestId("field-style-custom-label-0")).toHaveAttribute(
    "data-font",
    "kai",
  );
  await expect(page.getByTestId("field-style-custom-value-0")).toHaveAttribute(
    "data-font",
    "kai",
  );
  await expect(page.getByTestId("custom-label-0")).toHaveValue("班组");
  await expect(page.getByTestId("custom-value-0")).toHaveValue("巡检一组");
});

test("controls the corner signature and random verification information", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.getByTestId("photo-canvas");
  await expect(canvas).toBeVisible();
  const snapshot = () =>
    canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());

  await expect(page.locator(".brand-copy")).toContainText("合成专用");
  await expect(page.locator(".brand-copy")).toContainText("水印相机");
  await expect(page.getByTestId("window-minimize")).toBeVisible();
  await expect(page.getByTestId("window-maximize")).toBeVisible();
  await expect(page.getByTestId("window-close")).toBeVisible();

  const initial = await snapshot();
  await page.getByTestId("signature-label").fill("现场拍照");
  await page.getByTestId("signature-tag").fill("打卡记录");
  await expect.poll(snapshot).not.toBe(initial);
  const labelFontSelect = page.getByTestId("signature-label-font");
  const tagFontSelect = page.getByTestId("signature-tag-font");
  expect(await labelFontSelect.locator("option").count()).toBeGreaterThan(10);
  const beforeLabelFont = await snapshot();
  await labelFontSelect.selectOption("KaiTi");
  await expect(labelFontSelect).toHaveValue("KaiTi");
  await expect.poll(snapshot).not.toBe(beforeLabelFont);
  const beforeTagFont = await snapshot();
  await tagFontSelect.selectOption("SimSun");
  await expect(tagFontSelect).toHaveValue("SimSun");
  await expect.poll(snapshot).not.toBe(beforeTagFont);
  const beforeSignatureOff = await snapshot();
  await page.getByTestId("signature-toggle").click();
  await expect(page.getByTestId("signature-label")).toHaveCount(0);
  await expect.poll(snapshot).not.toBe(beforeSignatureOff);
  await page.getByTestId("signature-toggle").click();
  await expect(page.getByTestId("signature-label")).toHaveValue("现场拍照");

  const firstCode = await page.getByTestId("verification-code").textContent();
  expect(firstCode).toMatch(/^[A-HJ-NP-Z2-9]{14}$/);
  await expect(page.locator(".verification-meta")).toHaveCount(0);
  const verificationBox = await page.locator(".verification-box").innerText();
  expect(verificationBox).not.toContain("ID");
  expect(verificationBox).not.toMatch(/\bNO\b/i);
  const beforeRegenerate = await snapshot();
  await page.getByTestId("verification-regenerate").click();
  await expect
    .poll(() => page.getByTestId("verification-code").textContent())
    .not.toBe(firstCode);
  await expect.poll(snapshot).not.toBe(beforeRegenerate);

  const beforeVerificationOff = await snapshot();
  await page.getByTestId("verification-toggle").click();
  await expect(page.getByTestId("verification-code")).toHaveCount(0);
  await expect.poll(snapshot).not.toBe(beforeVerificationOff);
});

test("renders thirteen distinct templates and captures their output", async ({
  page,
}) => {
  const templateDir = path.join(artifactsDir, "templates-v2");
  await mkdir(templateDir, { recursive: true });
  const templateIds = [
    "field",
    "work",
    "project",
    "duty",
    "attendance",
    "onsite",
    "digital",
    "bigtime",
    "timecode",
    "custommark",
    "city",
    "postcard",
    "free",
  ];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  const canvas = page.getByTestId("photo-canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".template-card")).toHaveCount(templateIds.length);
  await page.screenshot({
    path: path.join(artifactsDir, "desktop-upgrade.png"),
  });

  const renders = new Set<string>();
  for (const templateId of templateIds) {
    await page.locator(`[data-template="${templateId}"]`).click();
    await expect(
      page.locator(`[data-template="${templateId}"]`),
    ).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() =>
        canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL()),
      )
      .not.toBe("");
    const render = await canvas.evaluate((element) =>
      (element as HTMLCanvasElement).toDataURL(),
    );
    renders.add(render);
    await canvas.screenshot({
      path: path.join(templateDir, `${templateId}.png`),
    });
  }
  expect(renders.size).toBe(templateIds.length);
  expect(errors).toEqual([]);
});

test("keeps the template clear of the corner modules on portrait photos", async ({
  page,
}) => {
  const portraitDir = path.join(artifactsDir, "portrait-check");
  await mkdir(portraitDir, { recursive: true });
  await page.goto("/");
  const portraitDataUrl = await page.evaluate(() => {
    const portrait = document.createElement("canvas");
    portrait.width = 900;
    portrait.height = 1400;
    const ctx = portrait.getContext("2d");
    if (!ctx) throw new Error("无法创建竖图测试画布");
    const gradient = ctx.createLinearGradient(0, 0, 900, 1400);
    gradient.addColorStop(0, "#73b7d8");
    gradient.addColorStop(0.55, "#e7b989");
    gradient.addColorStop(1, "#41566a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 900, 1400);
    return portrait.toDataURL("image/png");
  });
  const portraitBuffer = Buffer.from(portraitDataUrl.split(",")[1], "base64");
  await page.getByTestId("file-input").setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: portraitBuffer,
  });

  const canvas = page.getByTestId("photo-canvas");
  await expect(page.locator(".file-chip-dimensions")).toHaveText("900 × 1400");
  for (const templateId of ["field", "work", "postcard"]) {
    await page.locator(`[data-template="${templateId}"]`).click();
    await canvas.screenshot({
      path: path.join(portraitDir, `${templateId}.png`),
    });
  }

  const pngDownloadPromise = page.waitForEvent("download");
  await page.locator(".segmented-control button", { hasText: "PNG" }).click();
  await page.getByTestId("export-button").click();
  const pngDownload = await pngDownloadPromise;
  const portraitExport = path.join(portraitDir, "portrait-export.png");
  await pngDownload.saveAs(portraitExport);
  const png = await readFile(portraitExport);
  expect(readPngSize(png)).toEqual({ width: 900, height: 1400 });
});

test("renders the duty template in the real patrol watermark layout", async ({
  page,
}) => {
  const dutyDir = path.join(artifactsDir, "duty-layout");
  await mkdir(dutyDir, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  const canvas = page.getByTestId("photo-canvas");
  await expect(canvas).toBeVisible();
  await page.locator('[data-template="duty"]').click();
  await page.getByTestId("eyebrow-input").fill("执勤巡逻");
  await page.getByTestId("title-input").fill("工作记录");
  await page.getByTestId("date-input").fill("2026-12-17");
  await page.getByTestId("time-input").fill("11:10");
  await page
    .getByTestId("location-input")
    .fill("桂林市 · 桂林市公安局临桂派出所");
  await page.getByTestId("weather-input").fill("");

  await expect(page.locator(".position-status strong")).toHaveText("左下角");
  await expect(page.locator(".position-status small")).toHaveText("执勤巡逻");
  await expect(page.getByTestId("field-style-eyebrow")).toHaveAttribute(
    "data-color",
    "#172027",
  );
  await expect(page.getByTestId("field-style-time")).toHaveAttribute(
    "data-color",
    "#FFFFFF",
  );
  await expect.poll(() => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL())).not.toBe("");

  await canvas.screenshot({
    path: path.join(dutyDir, "duty-reference-layout.png"),
  });
  const referenceSnapshot = await canvas.evaluate(
    (element) => (element as HTMLCanvasElement).toDataURL(),
  );
  await page.getByTestId("weather-input").fill("晴 24°C");
  await page.getByTestId("custom-add").click();
  await page.getByTestId("custom-label-0").fill("带队");
  await page.getByTestId("custom-value-0").fill("临桂派出所民警");
  await expect
    .poll(() =>
      canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL()),
    )
    .not.toBe(referenceSnapshot);
  await canvas.screenshot({
    path: path.join(dutyDir, "duty-with-extras.png"),
  });
  await page.screenshot({
    path: path.join(dutyDir, "duty-desktop.png"),
  });
  expect(errors).toEqual([]);
});

test("imports a local photo and exports JPG and PNG at the original resolution", async ({
  page,
}) => {
  await mkdir(artifactsDir, { recursive: true });
  const originalStats = await stat(demoImagePath);
  await page.goto("/");
  await expect(page.getByTestId("photo-canvas")).toBeVisible();

  await page.getByTestId("file-input").setInputFiles(demoImagePath);
  await expect(page.locator(".file-chip-name")).toHaveText("demo-city.jpg");
  await expect(page.locator(".file-chip-dimensions")).toHaveText("1800 × 1107");
  await expect(page.getByTestId("filename-input")).toHaveValue("demo-city-合成专用");

  await page.locator('[data-template="timecode"]').click();
  await page.getByTestId("title-input").fill("外滩夜色记录");
  await page.getByTestId("location-input").fill("上海市 · 外滩");
  await page.getByTestId("date-input").fill("2026-12-17");
  await page.getByTestId("time-input").fill("19:30");

  const jpgDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-button").click();
  const jpgDownload = await jpgDownloadPromise;
  expect(jpgDownload.suggestedFilename()).toBe("demo-city-合成专用.jpg");
  const jpgPath = path.join(artifactsDir, "export-e2e.jpg");
  await jpgDownload.saveAs(jpgPath);
  const jpg = await readFile(jpgPath);
  expect(jpg[0]).toBe(0xff);
  expect(jpg[1]).toBe(0xd8);
  expect(jpg.length).toBeGreaterThan(80_000);
  expect(readJpegSize(jpg)).toEqual({ width: 1800, height: 1107 });

  await page.locator(".segmented-control button", { hasText: "PNG" }).click();
  const pngDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-button").click();
  const pngDownload = await pngDownloadPromise;
  expect(pngDownload.suggestedFilename()).toBe("demo-city-合成专用.png");
  const pngPath = path.join(artifactsDir, "export-e2e.png");
  await pngDownload.saveAs(pngPath);
  const png = await readFile(pngPath);
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(png.length).toBeGreaterThan(500_000);
  expect(readPngSize(png)).toEqual({ width: 1800, height: 1107 });

  const afterStats = await stat(demoImagePath);
  expect(afterStats.size).toBe(originalStats.size);
  await expect(page.getByTestId("toast")).toContainText("图片已导出");
});

test("keeps the compact layout inside the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByTestId("photo-canvas")).toBeVisible();
  await page.screenshot({
    path: path.join(artifactsDir, "mobile-layout.png"),
    fullPage: true,
  });
  const layout = await page.evaluate(() => {
    const overflowing = Array.from(document.querySelectorAll("button"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          style.display !== "none" &&
          rect.width > 0 &&
          rect.height > 0 &&
          element.scrollWidth > element.clientWidth + 2
        );
      })
      .map((element) => (element.textContent ?? "").trim())
      .filter(Boolean);
    return {
      pageWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      overflowing,
    };
  });
  expect(layout.pageWidth).toBeLessThanOrEqual(layout.clientWidth);
  expect(layout.overflowing).toEqual([]);
  await expect(page.getByTestId("export-button")).toBeVisible();
});
