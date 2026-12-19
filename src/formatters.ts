import type { WatermarkContent } from "./types";

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function dateParts(value: string) {
  const date = parseLocalDate(value);
  return {
    year: String(date.getFullYear()),
    month: String(date.getMonth() + 1).padStart(2, "0"),
    day: String(date.getDate()).padStart(2, "0"),
    weekday: WEEKDAYS[date.getDay()],
  };
}

export function dateLabel(value: string): string {
  const parts = dateParts(value);
  return parts.year + "." + parts.month + "." + parts.day;
}

export function dateChineseLabel(value: string): string {
  const parts = dateParts(value);
  return (
    parts.year +
    "年" +
    Number(parts.month) +
    "月" +
    Number(parts.day) +
    "日"
  );
}

export function dateWithWeekday(value: string): string {
  return dateLabel(value) + "  " + dateParts(value).weekday;
}

export function timeLabel(value: string): string {
  return /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : "--:--";
}

export function currentContent(): WatermarkContent {
  const now = new Date();
  const date =
    now.getFullYear() +
    "-" +
    String(now.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(now.getDate()).padStart(2, "0");
  const time =
    String(now.getHours()).padStart(2, "0") +
    ":" +
    String(now.getMinutes()).padStart(2, "0");

  return {
    eyebrow: "CITY WALK",
    title: "晚风经过这座城市",
    date,
    time,
    location: "上海市 · 外滩",
    weather: "晴 24°C",
    customFields: [],
  };
}

export function updateClock(content: WatermarkContent): WatermarkContent {
  const fresh = currentContent();
  return { ...content, date: fresh.date, time: fresh.time };
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "");
}

export function safeExportBase(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|[\s.]+$/g, "");
  return cleaned || "合成专用";
}
