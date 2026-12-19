import { invoke } from "@tauri-apps/api/core";

export const FALLBACK_SYSTEM_FONTS = [
  "Microsoft YaHei UI",
  "Microsoft YaHei",
  "DengXian",
  "SimHei",
  "SimSun",
  "KaiTi",
  "FangSong",
  "Bahnschrift",
  "Segoe UI",
  "Arial",
  "Arial Narrow",
  "Calibri",
  "Georgia",
  "Times New Roman",
  "Consolas",
];

interface TauriRuntimeWindow extends Window {
  __TAURI_INTERNALS__?: unknown;
}

export interface SystemFontResult {
  fonts: string[];
  fromSystem: boolean;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as TauriRuntimeWindow).__TAURI_INTERNALS__)
  );
}

export async function loadSystemFonts(): Promise<SystemFontResult> {
  if (!isTauriRuntime()) {
    return { fonts: FALLBACK_SYSTEM_FONTS, fromSystem: false };
  }
  try {
    const fonts = await invoke<string[]>("list_system_fonts");
    const cleaned = fonts
      .map((font) => font.trim())
      .filter(Boolean);
    if (cleaned.length > 0) {
      return { fonts: cleaned, fromSystem: true };
    }
  } catch {
    // 字体枚举失败时仍允许用户使用应用自带的常用字体。
  }
  return { fonts: FALLBACK_SYSTEM_FONTS, fromSystem: false };
}

export function buildFontChoices(
  fonts: string[],
  selectedFonts: Array<string | undefined>,
): string[] {
  const unique = new Map<string, string>();
  [...fonts, ...selectedFonts].forEach((value) => {
    const font = value?.trim();
    if (font) unique.set(font.toLocaleLowerCase(), font);
  });
  return Array.from(unique.values()).sort((left, right) =>
    left.localeCompare(right, "zh-CN", { numeric: true, sensitivity: "base" }),
  );
}

export function quoteFontFamily(name: string): string {
  return '"' + name.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

export function fontFamilyStack(
  name: string | undefined,
  fallback: string,
): string {
  const font = name?.trim();
  if (!font) return fallback;
  return quoteFontFamily(font) + ", " + fallback;
}
