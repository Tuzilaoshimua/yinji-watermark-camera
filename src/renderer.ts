import {
  dateChineseLabel,
  dateLabel,
  dateParts,
  dateWithWeekday,
  timeLabel,
} from "./formatters";
import { fontFamilyStack } from "./systemFonts";
import { fontStack } from "./templates";
import type {
  Box,
  CustomField,
  FreeBackdrop,
  SignatureStampState,
  TemplateId,
  VerificationState,
  WatermarkContent,
  WatermarkFieldKey,
  WatermarkStyle,
} from "./types";

interface RenderState {
  content: WatermarkContent;
  style: WatermarkStyle;
  signature?: SignatureStampState;
  verification?: VerificationState;
  layoutWidth?: number;
}

type Corner = "bottom-left" | "bottom-right" | "top-left";

interface TextTheme {
  primary: string;
  secondary: string;
  muted: string;
  border: string;
  light: boolean;
}

interface TextSegment {
  text: string;
  family: string;
  color: string;
  weight?: number;
}

interface InfoRow {
  label: string;
  segments: TextSegment[];
  labelFamily?: string;
  labelColor?: string;
}

function normalizeHex(color: string, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function hexToRgb(color: string): [number, number, number] {
  const value = normalizeHex(color, "#111923").slice(1);
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function withAlpha(color: string, alpha: number): string {
  const [red, green, blue] = hexToRgb(color);
  return "rgba(" + red + ", " + green + ", " + blue + ", " + alpha + ")";
}

function isLightColor(color: string): boolean {
  const [red, green, blue] = hexToRgb(color);
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 > 0.58;
}

function contrastText(color: string): string {
  return isLightColor(color) ? "#172027" : "#FFFFFF";
}

function textTheme(color: string): TextTheme {
  const light = isLightColor(color);
  const primary = light ? "#172027" : "#FFFFFF";
  return {
    primary,
    secondary: withAlpha(primary, light ? 0.72 : 0.84),
    muted: withAlpha(primary, light ? 0.56 : 0.64),
    border: withAlpha(primary, light ? 0.14 : 0.18),
    light,
  };
}

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: number,
  family: string,
) {
  ctx.font = weight + " " + Math.max(1, size) + "px " + family;
}

function validTextColor(color: string | undefined, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(color ?? "") ? (color as string) : fallback;
}

function fieldFamily(style: WatermarkStyle, key: WatermarkFieldKey): string {
  return fontStack(style.fieldStyles[key].fontId);
}

function fieldColor(style: WatermarkStyle, key: WatermarkFieldKey): string {
  return validTextColor(style.fieldStyles[key].color, "#FFFFFF");
}

function customFamily(field: CustomField, style: WatermarkStyle): string {
  return fontStack(field.fontId ?? style.fieldStyles.custom.fontId);
}

function customColor(field: CustomField, style: WatermarkStyle): string {
  return validTextColor(
    field.color ?? style.fieldStyles.custom.color,
    "#FFFFFF",
  );
}

function customLabelFamily(field: CustomField, style: WatermarkStyle): string {
  return fontStack(
    field.labelFontId ?? field.fontId ?? style.fieldStyles.custom.fontId,
  );
}

function customLabelColor(field: CustomField, style: WatermarkStyle): string {
  return validTextColor(
    field.labelColor ?? field.color ?? style.fieldStyles.custom.color,
    "#FFFFFF",
  );
}

function fieldSegment(
  style: WatermarkStyle,
  key: WatermarkFieldKey,
  text: string,
  weight?: number,
): TextSegment {
  return {
    text,
    family: fieldFamily(style, key),
    color: fieldColor(style, key),
    weight,
  };
}

function customSegment(
  field: CustomField,
  style: WatermarkStyle,
  text: string,
  weight?: number,
): TextSegment {
  return {
    text,
    family: customFamily(field, style),
    color: customColor(field, style),
    weight,
  };
}

function customSegments(
  field: CustomField,
  style: WatermarkStyle,
  weight?: number,
): TextSegment[] {
  const label = field.label.trim();
  const value = field.value.trim();
  const segments: TextSegment[] = [];
  if (label) {
    segments.push({
      text: value ? label + "：" : label,
      family: customLabelFamily(field, style),
      color: customLabelColor(field, style),
      weight,
    });
  }
  if (value) {
    segments.push({
      text: value,
      family: customFamily(field, style),
      color: customColor(field, style),
      weight,
    });
  }
  return segments;
}

function drawSegments(
  ctx: CanvasRenderingContext2D,
  segments: TextSegment[],
  x: number,
  y: number,
  options: {
    size: number;
    minSize?: number;
    maxWidth: number;
    weight?: number;
    align?: CanvasTextAlign;
  },
) {
  const visible = segments.filter((segment) => segment.text.length > 0);
  if (visible.length === 0) return 0;
  const weight = options.weight ?? 500;
  const minSize = options.minSize ?? Math.max(7, options.size * 0.6);
  let size = options.size;
  const measure = () => {
    let total = 0;
    for (const segment of visible) {
      setFont(ctx, size, segment.weight ?? weight, segment.family);
      total += ctx.measureText(segment.text).width;
    }
    return total;
  };
  let total = measure();
  while (size > minSize && total > options.maxWidth) {
    size *= 0.96;
    total = measure();
  }
  let cursor = x;
  if (options.align === "right") cursor -= total;
  if (options.align === "center") cursor -= total / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const segment of visible) {
    setFont(ctx, size, segment.weight ?? weight, segment.family);
    ctx.fillStyle = segment.color;
    ctx.fillText(segment.text, cursor, y);
    cursor += ctx.measureText(segment.text).width;
  }
  return total;
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  preferredSize: number,
  minimumSize: number,
  weight: number,
  family: string,
): number {
  let size = preferredSize;
  setFont(ctx, size, weight, family);
  while (size > minimumSize && ctx.measureText(text).width > maxWidth) {
    size *= 0.96;
    setFont(ctx, size, weight, family);
  }
  return size;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    size: number;
    minSize?: number;
    maxWidth: number;
    weight?: number;
    family: string;
    color: string;
    align?: CanvasTextAlign;
  },
) {
  const weight = options.weight ?? 500;
  const size = fitFont(
    ctx,
    text,
    options.maxWidth,
    options.size,
    options.minSize ?? Math.max(7, options.size * 0.6),
    weight,
    options.family,
  );
  ctx.fillStyle = options.color;
  ctx.textAlign = options.align ?? "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
  return size;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  options: { size: number; weight: number; family: string },
): string[] {
  const tokens =
    text.match(/[A-Za-z0-9]+(?:[._:/+-][A-Za-z0-9]+)*|\s+|./gu) ?? [];
  const widthOf = (value: string) => {
    setFont(ctx, options.size, options.weight, options.family);
    return ctx.measureText(value).width;
  };
  const lines: string[] = [];
  let current = "";
  const commit = () => {
    const line = current.trimEnd();
    if (line) lines.push(line);
    current = "";
  };
  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      if (current) current += " ";
      continue;
    }
    const candidate = current + token;
    if (!current || widthOf(candidate) <= maxWidth) {
      if (!current && widthOf(token) > maxWidth) {
        let chunk = "";
        for (const char of token) {
          if (chunk && widthOf(chunk + char) > maxWidth) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk += char;
          }
        }
        current = chunk;
      } else {
        current = candidate;
      }
    } else {
      commit();
      current = token;
    }
  }
  commit();
  return lines.length ? lines : [""];
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function scaledUnit(width: number, height: number, style: WatermarkStyle) {
  return (Math.min(width, height) / 1000) * style.scale;
}

function resolveOrigin(
  canvasWidth: number,
  canvasHeight: number,
  boxWidth: number,
  boxHeight: number,
  margin: number,
  corner: Corner,
  position: WatermarkStyle["position"],
  avoidBottomRight = false,
): { x: number; y: number } {
  let resolvedCorner = corner;
  if (resolvedCorner === "bottom-right" && avoidBottomRight) {
    resolvedCorner = "bottom-left";
  }
  let x = margin;
  let y = margin;
  if (resolvedCorner === "bottom-left") y = canvasHeight - margin - boxHeight;
  if (resolvedCorner === "bottom-right") {
    x = canvasWidth - margin - boxWidth;
    y = canvasHeight - margin - boxHeight;
  }
  if (position) {
    x = position.x * canvasWidth;
    y = position.y * canvasHeight;
  }
  return {
    x: Math.min(Math.max(0, x), Math.max(0, canvasWidth - boxWidth)),
    y: Math.min(Math.max(0, y), Math.max(0, canvasHeight - boxHeight)),
  };
}

function activeCustomFields(content: WatermarkContent, limit = 6): CustomField[] {
  return content.customFields
    .filter((field) => field.label.trim() || field.value.trim())
    .slice(0, limit);
}

function verificationLine(verification: VerificationState): string {
  return "防伪 " + verification.code;
}

function reservedCredentialWidth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): number {
  const { signature, verification, style } = state;
  if (!signature?.enabled && !verification?.enabled) return 0;

  const unit = scaledUnit(width, height, style);
  const margin = 34 * unit;
  const family = fieldFamily(style, "title");
  let usedWidth = 0;

  ctx.save();
  if (signature?.enabled) {
    const title = signature.label.trim() || "水印相机";
    const tag = signature.tag.trim() || "真实时间";
    const titleFamily = fontFamilyStack(signature.labelFont, family);
    const tagFamily = fontFamilyStack(signature.tagFont, family);
    setFont(ctx, 31 * unit, 720, titleFamily);
    const titleWidth = Math.min(width * 0.48, ctx.measureText(title).width);
    setFont(ctx, 14 * unit, 720, tagFamily);
    const tagWidth = Math.max(76 * unit, ctx.measureText(tag).width + 25 * unit);
    usedWidth = Math.max(
      usedWidth,
      Math.max(202 * unit, titleWidth + 42 * unit, tagWidth + 26 * unit),
    );
  }
  if (verification?.enabled) {
    const maxWidth = Math.min(width - margin * 2, 620 * unit);
    const line = verificationLine(verification);
    const size = fitFont(ctx, line, maxWidth, 14 * unit, 9 * unit, 550, family);
    setFont(ctx, size, 550, family);
    usedWidth = Math.max(usedWidth, Math.min(maxWidth, ctx.measureText(line).width));
  }
  ctx.restore();
  return usedWidth;
}

function buildInfoRows(
  content: WatermarkContent,
  style: WatermarkStyle,
): InfoRow[] {
  const rows: InfoRow[] = [
    {
      label: "拍摄时间",
      segments: [
        fieldSegment(style, "date", dateWithWeekday(content.date)),
        fieldSegment(style, "date", " · "),
        fieldSegment(style, "time", timeLabel(content.time)),
      ],
    },
    {
      label: "地点",
      segments: [
        fieldSegment(
          style,
          "location",
          content.location.trim() || "未填写地点",
        ),
      ],
    },
  ];
  if (content.weather.trim()) {
    rows.push({
      label: "天气",
      segments: [fieldSegment(style, "weather", content.weather.trim())],
    });
  }
  for (const field of activeCustomFields(content)) {
    rows.push({
      label: field.label.trim() || "备注",
      labelFamily: customLabelFamily(field, style),
      labelColor: customLabelColor(field, style),
      segments: [
        customSegment(field, style, field.value.trim() || "未填写"),
      ],
    });
  }
  return rows;
}

function drawLabeledRows(
  ctx: CanvasRenderingContext2D,
  rows: InfoRow[],
  x: number,
  firstBaseline: number,
  rowHeight: number,
  s: number,
  maxWidth: number,
  options: { labelFamily: string; theme: TextTheme; accent: string },
) {
  const labelWidth = Math.min(95 * s, maxWidth * 0.29);
  rows.forEach((row, index) => {
    const y = firstBaseline + index * rowHeight;
    drawText(ctx, row.label, x, y, {
      size: 13.5 * s,
      maxWidth: labelWidth - 8 * s,
      weight: 600,
      family: row.labelFamily ?? options.labelFamily,
      color: row.labelColor ?? options.theme.muted,
    });
    drawSegments(ctx, row.segments, x + labelWidth + 9 * s, y, {
      size: 16.5 * s,
      maxWidth: maxWidth - labelWidth - 9 * s,
      weight: 650,
    });
  });
}

function drawCustomRows(
  ctx: CanvasRenderingContext2D,
  style: WatermarkStyle,
  fields: CustomField[],
  x: number,
  firstBaseline: number,
  rowHeight: number,
  s: number,
  maxWidth: number,
  options: {
    accent: string;
    size?: number;
  },
) {
  fields.forEach((field, index) => {
    const y = firstBaseline + index * rowHeight;
    ctx.beginPath();
    ctx.arc(x + 3 * s, y - 5 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fillStyle = options.accent;
    ctx.fill();
    drawSegments(ctx, customSegments(field, style), x + 16 * s, y, {
      size: (options.size ?? 16.5) * s,
      maxWidth: maxWidth - 16 * s,
      weight: 600,
    });
  });
}

function drawBulletRows(
  ctx: CanvasRenderingContext2D,
  lines: TextSegment[][],
  x: number,
  firstBaseline: number,
  rowHeight: number,
  s: number,
  maxWidth: number,
  options: { accent: string; size?: number },
) {
  lines.forEach((line, index) => {
    const y = firstBaseline + index * rowHeight;
    ctx.beginPath();
    ctx.arc(x + 3 * s, y - 5 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fillStyle = options.accent;
    ctx.fill();
    drawSegments(ctx, line, x + 16 * s, y, {
      size: (options.size ?? 16.5) * s,
      maxWidth: maxWidth - 16 * s,
      weight: 600,
    });
  });
}

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  s: number,
) {
  ctx.save();
  roundedRect(ctx, x, y, width, height, radius);
  ctx.clip();
  const random = seededRandom(7103 + Math.round(width * 3) + Math.round(height));
  const fiberCount = Math.min(
    520,
    Math.max(90, Math.round((width * height) / Math.max(1, 5200 * s * s))),
  );
  for (let index = 0; index < fiberCount; index += 1) {
    const px = x + random() * width;
    const py = y + random() * height;
    const length = (4 + random() * 21) * s;
    const angle = random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(angle) * length, py + Math.sin(angle) * length);
    ctx.strokeStyle =
      index % 3 === 0 ? "rgba(255,255,255,0.16)" : "rgba(72,57,39,0.07)";
    ctx.lineWidth = Math.max(0.5 * s, 0.6);
    ctx.stroke();
  }
  const fleckCount = Math.round(fiberCount * 2.5);
  for (let index = 0; index < fleckCount; index += 1) {
    const size = Math.max(0.6 * s, (0.4 + random() * 1.1) * s);
    ctx.fillStyle =
      index % 2 === 0 ? "rgba(67,52,36,0.055)" : "rgba(255,255,255,0.12)";
    ctx.fillRect(x + random() * width, y + random() * height, size, size);
  }
  ctx.restore();
}

function drawField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 232 + fields.length * 29;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (590 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 590 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const theme = textTheme(style.panelColor);
  const accent = style.accent;

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 10 * s;
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, withAlpha(style.panelColor, theme.light ? 0.97 : 0.93));
  gradient.addColorStop(1, withAlpha(style.panelColor, theme.light ? 0.89 : 0.79));
  roundedRect(ctx, x, y, w, h, 18 * s);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  roundedRect(ctx, x + 25 * s, y + 27 * s, 6 * s, h - 54 * s, 3 * s);
  ctx.fillStyle = accent;
  ctx.fill();

  const contentX = x + 52 * s;
  const weatherText = content.weather.trim();
  if (weatherText) {
    setFont(ctx, 13 * s, 600, fieldFamily(style, "weather"));
    const chipW = Math.min(w * 0.34, ctx.measureText(weatherText).width + 24 * s);
    const chipX = x + w - 24 * s - chipW;
    roundedRect(ctx, chipX, y + 20 * s, chipW, 29 * s, 14.5 * s);
    ctx.fillStyle = withAlpha(theme.primary, 0.09);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.stroke();
    drawText(ctx, weatherText, chipX + chipW / 2, y + 40 * s, {
      size: 13 * s,
      maxWidth: chipW - 14 * s,
      weight: 600,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "center",
    });
  }

  drawText(ctx, content.eyebrow || "FIELD NOTE", contentX, y + 40 * s, {
    size: 14 * s,
    maxWidth: w * 0.5,
    weight: 700,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  drawText(ctx, content.title || "未命名场景", contentX, y + 92 * s, {
    size: 41 * s,
    maxWidth: w - 82 * s,
    weight: 700,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawCustomRows(ctx, style, fields, contentX, y + 127 * s, 29 * s, s, w - 82 * s, {
    accent,
  });
  drawSegments(
    ctx,
    [
      fieldSegment(style, "date", dateWithWeekday(content.date)),
      fieldSegment(style, "date", "  ·  "),
      fieldSegment(style, "time", timeLabel(content.time)),
    ],
    contentX,
    y + (153 + fields.length * 29) * s,
    {
      size: 19 * s,
      maxWidth: w - 82 * s,
      weight: 600,
    },
  );
  ctx.beginPath();
  ctx.arc(contentX + 4 * s, y + (187 + fields.length * 29) * s, 3.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  drawText(
    ctx,
    content.location || "未填写地点",
    contentX + 18 * s,
    y + (194 + fields.length * 29) * s,
    {
      size: 18 * s,
      maxWidth: w - 100 * s,
      weight: 500,
      family: fieldFamily(style, "location"),
      color: fieldColor(style, "location"),
    },
  );
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawWork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const rows = buildInfoRows(content, style);
  const baseHeightUnits = Math.max(172, 123 + (rows.length - 1) * 36);
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (580 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 580 * s;
  const h = Math.max(172 * s, (123 + (rows.length - 1) * 36) * s);
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 9 * s;
  roundedRect(ctx, x, y, w, h, 14 * s);
  ctx.fillStyle = withAlpha(style.panelColor, theme.light ? 0.97 : 0.92);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  ctx.save();
  roundedRect(ctx, x, y, w, h, 14 * s);
  ctx.clip();
  ctx.fillStyle = style.accent;
  ctx.fillRect(x, y, w, 58 * s);
  ctx.restore();

  drawText(ctx, content.title || "工作记录", x + 28 * s, y + 39 * s, {
    size: 27 * s,
    maxWidth: w * 0.62,
    weight: 750,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawText(ctx, content.eyebrow || "WORK LOG", x + w - 26 * s, y + 37 * s, {
    size: 13 * s,
    maxWidth: w * 0.3,
    weight: 700,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
    align: "right",
  });
  drawLabeledRows(ctx, rows, x + 28 * s, y + 96 * s, 36 * s, s, w - 56 * s, {
    labelFamily: fieldFamily(style, "title"),
    theme,
    accent: style.accent,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawProject(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const focusField = fields[0];
  const focusSegments: TextSegment[] = focusField
    ? customSegments(focusField, style, 750)
    : [
        {
          text: content.eyebrow
            ? content.eyebrow + " · 工程记录"
            : "工程记录",
          family: fieldFamily(style, "eyebrow"),
          color: "#172027",
          weight: 750,
        },
      ];
  const rows: InfoRow[] = [
    {
      label: "拍摄时间",
      segments: [
        fieldSegment(style, "date", dateWithWeekday(content.date)),
        fieldSegment(style, "date", " · "),
        fieldSegment(style, "time", timeLabel(content.time)),
      ],
    },
    {
      label: "地点",
      segments: [
        fieldSegment(
          style,
          "location",
          content.location.trim() || "未填写地点",
        ),
      ],
    },
  ];
  if (content.weather.trim()) {
    rows.push({
      label: "天气",
      segments: [fieldSegment(style, "weather", content.weather.trim())],
    });
  }
  for (const field of fields.slice(1)) {
    rows.push({
      label: field.label.trim() || "备注",
      labelFamily: customLabelFamily(field, style),
      labelColor: customLabelColor(field, style),
      segments: [
        customSegment(field, style, field.value.trim() || "未填写"),
      ],
    });
  }
  const baseHeightUnits = Math.max(184, 153 + (rows.length - 1) * 35);
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (580 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 580 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 9 * s;
  roundedRect(ctx, x, y, w, h, 10 * s);
  ctx.fillStyle = withAlpha(style.panelColor, theme.light ? 0.98 : 0.93);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  ctx.save();
  roundedRect(ctx, x, y, w, h, 10 * s);
  ctx.clip();
  ctx.fillStyle = style.accent;
  ctx.fillRect(x, y, w, 58 * s);
  ctx.fillStyle = "#FFD84D";
  ctx.fillRect(x, y + 58 * s, w, 40 * s);
  ctx.restore();

  drawText(ctx, content.title || "工程记录", x + 28 * s, y + 39 * s, {
    size: 27 * s,
    maxWidth: w * 0.65,
    weight: 750,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawText(ctx, content.eyebrow || "PROJECT", x + w - 26 * s, y + 37 * s, {
    size: 13 * s,
    maxWidth: w * 0.28,
    weight: 700,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
    align: "right",
  });
  drawSegments(ctx, focusSegments, x + 28 * s, y + 85 * s, {
    size: 19 * s,
    maxWidth: w - 56 * s,
    weight: 750,
  });
  drawLabeledRows(ctx, rows, x + 28 * s, y + 128 * s, 35 * s, s, w - 56 * s, {
    labelFamily: fieldFamily(style, "title"),
    theme,
    accent: style.accent,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawDuty(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 36 * unit;
  const fields = activeCustomFields(content);
  const locationText = content.location.trim() || "未填写地点";
  const weatherText = content.weather.trim();
  const panelWidthUnits = 540;

  const eyebrowText = content.eyebrow.trim() || "执勤巡逻";
  const eyebrowFamily = fieldFamily(style, "eyebrow");
  const titleFamily = fieldFamily(style, "title");
  const dateFamily = fieldFamily(style, "date");
  const timeFamily = fieldFamily(style, "time");
  const locationFamily = fieldFamily(style, "location");
  const weatherFamily = fieldFamily(style, "weather");

  setFont(ctx, 40, 800, eyebrowFamily);
  const pillWidthUnits = Math.min(
    panelWidthUnits * 0.42,
    ctx.measureText(eyebrowText).width + 28,
  );
  const titleXUnits = 18 + pillWidthUnits + 26;
  const titleMaxWidthUnits = panelWidthUnits - titleXUnits - 20;

  const timeText = timeLabel(content.time);
  setFont(ctx, 78, 800, timeFamily);
  const timeWidthUnits = Math.min(
    panelWidthUnits * 0.42,
    ctx.measureText(timeText).width,
  );
  const dateXUnits = 20 + timeWidthUnits + 10;
  const dateText = dateChineseLabel(content.date);
  const dateMaxWidthUnits = panelWidthUnits - dateXUnits - 20;

  const locationXUnits = 92;
  const locationMaxWidthUnits = panelWidthUnits - locationXUnits - 10;
  const locationLines = wrapText(ctx, locationText, locationMaxWidthUnits, {
    size: 36,
    weight: 650,
    family: locationFamily,
  });
  const locationBaselineUnits = 260;
  const locationLineHeightUnits = 45;
  const locationBottomUnits =
    locationBaselineUnits +
    Math.max(0, locationLines.length - 1) * locationLineHeightUnits +
    10;
  const customStartUnits =
    locationBaselineUnits +
    locationLines.length * locationLineHeightUnits +
    2;
  const customBottomUnits = fields.length
    ? customStartUnits + (fields.length - 1) * 30 + 12
    : 0;
  const weatherReserveUnits = weatherText ? 24 : 0;
  const contentBottomUnits = Math.max(locationBottomUnits, customBottomUnits);
  const baseHeightUnits = Math.max(
    332,
    contentBottomUnits + 16 + weatherReserveUnits,
  );

  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (panelWidthUnits * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = panelWidthUnits * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(
    width,
    height,
    w,
    h,
    margin,
    "bottom-left",
    style.position,
  );
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 22 * s;
  ctx.shadowOffsetY = 8 * s;
  roundedRect(ctx, x, y, w, h, 18 * s);
  ctx.fillStyle = withAlpha(style.panelColor, 0.9);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  const pillX = x + 18 * s;
  const pillY = y + 12 * s;
  const pillW = pillWidthUnits * s;
  const pillH = 74 * s;
  roundedRect(ctx, pillX, pillY, pillW, pillH, 2 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(ctx, eyebrowText, pillX + pillW / 2, y + 63 * s, {
    size: 40 * s,
    minSize: 22 * s,
    maxWidth: pillW - 18 * s,
    weight: 800,
    family: eyebrowFamily,
    color: fieldColor(style, "eyebrow"),
    align: "center",
  });
  drawText(ctx, content.title || "工作记录", x + titleXUnits * s, y + 64 * s, {
    size: 38 * s,
    minSize: 22 * s,
    maxWidth: titleMaxWidthUnits * s,
    weight: 650,
    family: titleFamily,
    color: fieldColor(style, "title"),
  });

  const ruleStart = pillX + pillW;
  const ruleEnd = x + w - 26 * s;
  ctx.fillStyle = style.accent;
  ctx.fillRect(
    ruleStart,
    y + 86 * s,
    Math.max(2 * s, ruleEnd - ruleStart),
    5.5 * s,
  );

  const chevronTop = y + 100 * s;
  const chevronHeight = 11 * s;
  const chevronWidth = 5.5 * s;
  ctx.strokeStyle = withAlpha(style.accent, 0.82);
  ctx.lineWidth = Math.max(1, 2.1 * s);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (
    let cursor = x + 20 * s;
    cursor + chevronWidth <= x + w - 26 * s;
    cursor += 13 * s
  ) {
    ctx.beginPath();
    ctx.moveTo(cursor, chevronTop);
    ctx.lineTo(cursor + chevronWidth, chevronTop + chevronHeight / 2);
    ctx.lineTo(cursor, chevronTop + chevronHeight);
    ctx.stroke();
  }
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";

  drawText(ctx, timeText, x + 20 * s, y + 195 * s, {
    size: 78 * s,
    minSize: 34 * s,
    maxWidth: panelWidthUnits * 0.42 * s,
    weight: 800,
    family: timeFamily,
    color: fieldColor(style, "time"),
  });
  drawText(ctx, dateText, x + dateXUnits * s, y + 186 * s, {
    size: 40 * s,
    minSize: 20 * s,
    maxWidth: dateMaxWidthUnits * s,
    weight: 650,
    family: dateFamily,
    color: fieldColor(style, "date"),
  });

  roundedRect(ctx, x + 36 * s, y + 240 * s, 22 * s, 15 * s, 2 * s);
  ctx.fillStyle = "#F8231B";
  ctx.fill();
  locationLines.forEach((line, index) => {
    drawText(
      ctx,
      line,
      x + locationXUnits * s,
      y + (locationBaselineUnits + index * locationLineHeightUnits) * s,
      {
        size: 36 * s,
        minSize: 20 * s,
        maxWidth: locationMaxWidthUnits * s,
        weight: 650,
        family: locationFamily,
        color: fieldColor(style, "location"),
      },
    );
  });

  if (fields.length > 0) {
    drawCustomRows(
      ctx,
      style,
      fields,
      x + 76 * s,
      y + customStartUnits * s,
      30 * s,
      s,
      w - 96 * s,
      { accent: style.accent, size: 16 },
    );
  }

  if (weatherText) {
    drawText(ctx, weatherText, x + w - 20 * s, y + h - 15 * s, {
      size: 17 * s,
      minSize: 11 * s,
      maxWidth: w * 0.5,
      weight: 550,
      family: weatherFamily,
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }

  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawAttendance(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const rows: InfoRow[] = [];
  if (content.weather.trim()) {
    rows.push({
      label: "天气",
      segments: [fieldSegment(style, "weather", content.weather.trim())],
    });
  }
  rows.push({
    label: "地点",
    segments: [
      fieldSegment(
        style,
        "location",
        content.location.trim() || "未填写地点",
      ),
    ],
  });
  for (const field of fields) {
    rows.push({
      label: field.label.trim() || "备注",
      labelFamily: customLabelFamily(field, style),
      labelColor: customLabelColor(field, style),
      segments: [
        customSegment(field, style, field.value.trim() || "未填写"),
      ],
    });
  }
  const baseHeightUnits = Math.max(188, 176 + (rows.length - 1) * 34);
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (570 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 570 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 9 * s;
  roundedRect(ctx, x, y, w, h, 16 * s);
  ctx.fillStyle = withAlpha(style.panelColor, theme.light ? 0.97 : 0.93);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  const badgeText = content.eyebrow.trim()
    ? "✓ " + content.eyebrow.trim()
    : "✓ 打卡";
  setFont(ctx, 20 * s, 750, fieldFamily(style, "eyebrow"));
  const badgeW = ctx.measureText(badgeText).width + 26 * s;
  roundedRect(ctx, x + 24 * s, y + 22 * s, badgeW, 42 * s, 8 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(ctx, badgeText, x + 24 * s + badgeW / 2, y + 50 * s, {
    size: 20 * s,
    maxWidth: badgeW - 14 * s,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
    align: "center",
  });
  drawText(ctx, timeLabel(content.time), x + badgeW + 44 * s, y + 66 * s, {
    size: 54 * s,
    maxWidth: w - badgeW - 68 * s,
    weight: 750,
    family: fieldFamily(style, "time"),
    color: fieldColor(style, "time"),
  });
  drawText(ctx, dateWithWeekday(content.date), x + 26 * s, y + 104 * s, {
    size: 18 * s,
    maxWidth: w * 0.52,
    weight: 600,
    family: fieldFamily(style, "date"),
    color: fieldColor(style, "date"),
  });
  drawText(ctx, content.title || "考勤记录", x + w - 24 * s, y + 104 * s, {
    size: 18 * s,
    maxWidth: w * 0.38,
    weight: 650,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
    align: "right",
  });
  ctx.fillStyle = theme.border;
  ctx.fillRect(x + 24 * s, y + 120 * s, w - 48 * s, Math.max(1, s));
  drawLabeledRows(ctx, rows, x + 26 * s, y + 151 * s, 34 * s, s, w - 52 * s, {
    labelFamily: fieldFamily(style, "title"),
    theme,
    accent: style.accent,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawOnsite(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 46 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 195 + fields.length * 27;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (700 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 700 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "top-left", style.position);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
  ctx.shadowBlur = 18 * s;
  ctx.shadowOffsetY = 5 * s;
  drawText(ctx, content.eyebrow || "SITE PHOTO", x, y + 25 * s, {
    size: 16 * s,
    maxWidth: content.weather.trim() ? w * 0.58 : w,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  if (content.weather.trim()) {
    drawText(ctx, content.weather.trim(), x + w, y + 25 * s, {
      size: 14 * s,
      maxWidth: w * 0.36,
      weight: 650,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }
  drawText(ctx, content.title || "现场拍照", x, y + 84 * s, {
    size: 76 * s,
    maxWidth: w,
    weight: 800,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  ctx.fillStyle = style.accent;
  ctx.fillRect(x, y + 102 * s, 68 * s, Math.max(2, 3 * s));
  drawSegments(
    ctx,
    [
      fieldSegment(style, "date", dateWithWeekday(content.date)),
      fieldSegment(style, "date", "   "),
      fieldSegment(style, "time", timeLabel(content.time)),
    ],
    x,
    y + 137 * s,
    {
    size: 28 * s,
    maxWidth: w,
    weight: 650,
    },
  );
  ctx.beginPath();
  ctx.arc(x + 4 * s, y + 154 * s, 3.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(
    ctx,
    content.location || "未填写地点",
    x + 18 * s,
    y + 161 * s,
    {
      size: 18 * s,
      maxWidth: w - 18 * s,
      weight: 550,
      family: fieldFamily(style, "location"),
      color: fieldColor(style, "location"),
    },
  );
  drawCustomRows(ctx, style, fields, x, y + 190 * s, 27 * s, s, w, {
    accent: style.accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawDigital(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const bodyLines: TextSegment[][] = [
    [
      fieldSegment(
        style,
        "location",
        content.location.trim() || "未填写地点",
      ),
    ],
  ];
  if (content.weather.trim()) {
    bodyLines.push([
      fieldSegment(style, "weather", content.weather.trim()),
    ]);
  }
  for (const field of fields) {
    bodyLines.push(customSegments(field, style));
  }
  const baseHeightUnits = 205 + (bodyLines.length - 1) * 27;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (560 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 560 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const lcdTheme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 9 * s;
  roundedRect(ctx, x, y, w, h, 16 * s);
  ctx.fillStyle = withAlpha(style.panelColor, 0.38);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  roundedRect(ctx, x + 17 * s, y + 17 * s, w - 34 * s, 94 * s, 10 * s);
  ctx.fillStyle = withAlpha(style.panelColor, 0.95);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.stroke();
  for (const dotX of [x + 34 * s, x + w - 34 * s]) {
    ctx.beginPath();
    ctx.arc(dotX, y + 33 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
    ctx.fill();
  }
  drawText(ctx, content.eyebrow || "TIME READER", x + 31 * s, y + 43 * s, {
    size: 12.5 * s,
    maxWidth: w * 0.35,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  drawText(ctx, dateLabel(content.date), x + w - 31 * s, y + 43 * s, {
    size: 14 * s,
    maxWidth: w * 0.34,
    weight: 650,
    family: fieldFamily(style, "date"),
    color: fieldColor(style, "date"),
    align: "right",
  });
  drawText(ctx, timeLabel(content.time), x + w / 2, y + 97 * s, {
    size: 55 * s,
    maxWidth: w - 72 * s,
    weight: 750,
    family: fieldFamily(style, "time"),
    color: fieldColor(style, "time"),
    align: "center",
  });

  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 14 * s;
  ctx.shadowOffsetY = 4 * s;
  drawText(ctx, content.title || "秒表记录", x + 24 * s, y + 146 * s, {
    size: 26 * s,
    maxWidth: w - 48 * s,
    weight: 700,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawBulletRows(ctx, bodyLines, x + 24 * s, y + 178 * s, 27 * s, s, w - 48 * s, {
    accent: style.accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawBigTime(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 44 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 225 + fields.length * 27;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (660 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 660 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const time = timeLabel(content.time);
  const [hours, minutes] = time.split(":");
  const timeFamily = fieldFamily(style, "time");
  const timeColor = fieldColor(style, "time");

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
  ctx.shadowBlur = 18 * s;
  ctx.shadowOffsetY = 5 * s;
  drawText(ctx, content.eyebrow || "BIG TIME", x, y + 25 * s, {
    size: 14 * s,
    maxWidth: w * 0.45,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  drawText(ctx, content.title || "此刻", x + w, y + 25 * s, {
    size: 18 * s,
    maxWidth: w * 0.48,
    weight: 650,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
    align: "right",
  });

  const timeSize = fitFont(ctx, time, w, 92 * s, 54 * s, 750, timeFamily);
  setFont(ctx, timeSize, 750, timeFamily);
  const hoursWidth = ctx.measureText(hours || "--").width;
  const colonWidth = ctx.measureText(":").width;
  const minutesWidth = ctx.measureText(minutes || "--").width;
  const totalWidth = hoursWidth + colonWidth + minutesWidth;
  let cursorX = x + Math.max(0, (w - totalWidth) / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = timeColor;
  ctx.fillText(hours || "--", cursorX, y + 113 * s);
  cursorX += hoursWidth;
  ctx.fillStyle = style.accent;
  ctx.fillText(":", cursorX, y + 113 * s);
  cursorX += colonWidth;
  ctx.fillStyle = timeColor;
  ctx.fillText(minutes || "--", cursorX, y + 113 * s);

  const dateWeatherSegments = [
    fieldSegment(style, "date", dateWithWeekday(content.date)),
  ];
  if (content.weather.trim()) {
    dateWeatherSegments.push(
      fieldSegment(style, "weather", "  ·  " + content.weather.trim()),
    );
  }
  drawSegments(ctx, dateWeatherSegments, x, y + 153 * s, {
    size: 22 * s,
    maxWidth: w,
    weight: 650,
  });
  ctx.beginPath();
  ctx.arc(x + 4 * s, y + 180 * s, 3.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(ctx, content.location || "未填写地点", x + 18 * s, y + 187 * s, {
    size: 18 * s,
    maxWidth: w - 18 * s,
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  drawCustomRows(ctx, style, fields, x, y + 216 * s, 27 * s, s, w, {
    accent: style.accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawTimecode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 42 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 178 + fields.length * 27;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (700 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 700 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "top-left", style.position);
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 10 * s;
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, withAlpha(style.panelColor, theme.light ? 0.97 : 0.93));
  gradient.addColorStop(1, withAlpha(style.panelColor, theme.light ? 0.9 : 0.8));
  roundedRect(ctx, x, y, w, h, 16 * s);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  roundedRect(ctx, x, y + 18 * s, 6 * s, h - 36 * s, 3 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();

  const contentX = x + 31 * s;
  drawText(ctx, content.eyebrow || "TIME MARK", contentX, y + 35 * s, {
    size: 14 * s,
    maxWidth: w * 0.4,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  if (content.weather.trim()) {
    drawText(ctx, content.weather.trim(), x + w - 28 * s, y + 35 * s, {
      size: 14 * s,
      maxWidth: w * 0.34,
      weight: 600,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }
  drawText(ctx, timeLabel(content.time), contentX, y + 105 * s, {
    size: 64 * s,
    maxWidth: 185 * s,
    weight: 750,
    family: fieldFamily(style, "time"),
    color: fieldColor(style, "time"),
  });
  roundedRect(ctx, contentX, y + 123 * s, 56 * s, 3 * s, 1.5 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();

  const dividerX = x + 232 * s;
  ctx.fillStyle = theme.border;
  ctx.fillRect(dividerX, y + 29 * s, Math.max(1, s), h - 58 * s);
  const rightX = dividerX + 27 * s;
  const rightWidth = x + w - 27 * s - rightX;
  drawText(ctx, dateLabel(content.date), rightX, y + 61 * s, {
    size: 25 * s,
    maxWidth: rightWidth,
    weight: 700,
    family: fieldFamily(style, "date"),
    color: fieldColor(style, "date"),
  });
  drawText(ctx, content.title || "未命名场景", rightX, y + 100 * s, {
    size: 24 * s,
    maxWidth: rightWidth,
    weight: 650,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawText(ctx, content.location || "未填写地点", rightX, y + 139 * s, {
    size: 17 * s,
    maxWidth: rightWidth,
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  drawCustomRows(ctx, style, fields, rightX, y + 169 * s, 27 * s, s, rightWidth, {
    accent: style.accent,
    size: 15.5,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawCustomMark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 190 + fields.length * 31;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (570 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 570 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 24 * s;
  ctx.shadowOffsetY = 9 * s;
  roundedRect(ctx, x, y, w, h, 16 * s);
  ctx.fillStyle = withAlpha(style.panelColor, theme.light ? 0.97 : 0.92);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  roundedRect(ctx, x + 22 * s, y + 24 * s, 6 * s, h - 48 * s, 3 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();
  const contentX = x + 48 * s;
  drawText(ctx, content.eyebrow || "CUSTOM NOTE", contentX, y + 35 * s, {
    size: 13.5 * s,
    maxWidth: content.weather.trim() ? w * 0.52 : w - 76 * s,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  if (content.weather.trim()) {
    drawText(ctx, content.weather.trim(), x + w - 32 * s, y + 35 * s, {
      size: 13.5 * s,
      maxWidth: w * 0.36,
      weight: 600,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }
  drawText(ctx, content.title || "自定义水印", contentX, y + 78 * s, {
    size: 34 * s,
    maxWidth: w - 76 * s,
    weight: 720,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  ctx.fillStyle = theme.border;
  ctx.fillRect(contentX, y + 95 * s, w - 76 * s, Math.max(1, s));
  drawCustomRows(ctx, style, fields, contentX, y + 122 * s, 31 * s, s, w - 76 * s, {
    accent: style.accent,
  });
  const detailY = y + (122 + fields.length * 31) * s;
  drawSegments(
    ctx,
    [
      fieldSegment(style, "date", dateWithWeekday(content.date)),
      fieldSegment(style, "date", "  ·  "),
      fieldSegment(style, "time", timeLabel(content.time)),
    ],
    contentX,
    detailY,
    {
      size: 19 * s,
      maxWidth: w - 76 * s,
      weight: 650,
    },
  );
  drawText(ctx, content.location || "未填写地点", contentX, detailY + 37 * s, {
    size: 18 * s,
    maxWidth: w - 76 * s,
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawCity(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 46 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 162 + fields.length * 26;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (620 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 620 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const parts = dateParts(content.date);
  const accent = style.accent;
  const time = timeLabel(content.time);
  const dateFamily = fieldFamily(style, "date");
  const dateColor = fieldColor(style, "date");

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
  ctx.shadowBlur = 18 * s;
  ctx.shadowOffsetY = 5 * s;

  setFont(ctx, 104 * s, 750, dateFamily);
  const dayWidth = ctx.measureText(parts.day).width;
  ctx.fillStyle = dateColor;
  ctx.textAlign = "left";
  ctx.fillText(parts.day, x, y + 101 * s);

  const dividerX = x + dayWidth + 18 * s;
  roundedRect(ctx, dividerX, y + 22 * s, 4 * s, 82 * s, 2 * s);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.shadowColor = "rgba(0, 0, 0, 0.62)";

  drawText(ctx, parts.month, dividerX + 18 * s, y + 51 * s, {
    size: 27 * s,
    maxWidth: 88 * s,
    weight: 750,
    family: dateFamily,
    color: dateColor,
  });
  drawText(ctx, parts.year, dividerX + 18 * s, y + 82 * s, {
    size: 19 * s,
    maxWidth: 92 * s,
    weight: 550,
    family: dateFamily,
    color: dateColor,
  });
  drawText(ctx, parts.weekday, dividerX + 18 * s, y + 108 * s, {
    size: 15 * s,
    maxWidth: 88 * s,
    weight: 650,
    family: dateFamily,
    color: dateColor,
  });

  const rightX = dividerX + 128 * s;
  const rightWidth = Math.max(80 * s, x + w - rightX);
  drawText(ctx, content.eyebrow || "CITY WALK", rightX, y + 25 * s, {
    size: 14 * s,
    maxWidth: rightWidth,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  drawText(ctx, content.title || "未命名场景", rightX, y + 65 * s, {
    size: 37 * s,
    maxWidth: rightWidth,
    weight: 720,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  const timeAndWeather = [fieldSegment(style, "time", time)];
  if (content.weather.trim()) {
    timeAndWeather.push(
      fieldSegment(style, "time", "  ·  "),
      fieldSegment(style, "weather", content.weather.trim()),
    );
  }
  drawSegments(ctx, timeAndWeather, rightX, y + 108 * s, {
    size: 25 * s,
    maxWidth: rightWidth,
    weight: 650,
  });
  ctx.shadowColor = "transparent";
  roundedRect(ctx, rightX, y + 125 * s, 24 * s, 3 * s, 1.5 * s);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
  drawText(ctx, content.location || "未填写地点", rightX + 34 * s, y + 133 * s, {
    size: 17 * s,
    maxWidth: Math.max(40 * s, rightWidth - 34 * s),
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  drawCustomRows(ctx, style, fields, rightX, y + 156 * s, 26 * s, s, rightWidth, {
    accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawPostcard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 42 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 250 + fields.length * 28;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (540 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 540 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(
    state.layoutWidth ?? width,
    height,
    w,
    h,
    margin,
    "bottom-right",
    style.position,
    Boolean(state.signature?.enabled || state.verification?.enabled),
  );
  const theme = textTheme(style.panelColor);

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.shadowColor = "rgba(0, 0, 0, 0.36)";
  ctx.shadowBlur = 28 * s;
  ctx.shadowOffsetY = 12 * s;
  roundedRect(ctx, x, y, w, h, 10 * s);
  ctx.fillStyle = withAlpha(style.panelColor, 0.97);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke();

  if (style.paperTexture) {
    drawPaperTexture(ctx, x, y, w, h, 10 * s, s);
  }

  ctx.save();
  roundedRect(ctx, x, y, w, h, 10 * s);
  ctx.clip();
  ctx.fillStyle = style.accent;
  ctx.fillRect(x, y, w, 10 * s);
  ctx.restore();

  const contentX = x + 38 * s;
  roundedRect(ctx, contentX, y + 38 * s, 24 * s, 4 * s, 2 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(ctx, content.eyebrow || "POSTCARD", contentX + 34 * s, y + 46 * s, {
    size: 13 * s,
    maxWidth: w * 0.44,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  if (content.weather.trim()) {
    drawText(ctx, content.weather.trim(), x + w - 38 * s, y + 46 * s, {
      size: 13 * s,
      maxWidth: w * 0.3,
      weight: 650,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }
  drawText(ctx, content.title || "未命名场景", contentX, y + 109 * s, {
    size: 36 * s,
    maxWidth: w - 76 * s,
    weight: 720,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  ctx.fillStyle = theme.border;
  ctx.fillRect(contentX, y + 135 * s, w - 76 * s, Math.max(1, s));
  drawSegments(
    ctx,
    [
      fieldSegment(style, "date", dateWithWeekday(content.date)),
      fieldSegment(style, "date", "  ·  "),
      fieldSegment(style, "time", timeLabel(content.time)),
    ],
    contentX,
    y + 181 * s,
    {
      size: 21 * s,
      maxWidth: w - 76 * s,
      weight: 700,
    },
  );
  ctx.beginPath();
  ctx.arc(contentX + 4 * s, y + 213 * s, 3.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = style.accent;
  ctx.fill();
  drawText(ctx, content.location || "未填写地点", contentX + 18 * s, y + 220 * s, {
    size: 17 * s,
    maxWidth: w - 96 * s,
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  drawCustomRows(ctx, style, fields, contentX, y + 247 * s, 28 * s, s, w - 76 * s, {
    accent: style.accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawFree(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
): Box {
  const { content, style } = state;
  const unit = scaledUnit(width, height, style);
  const margin = 40 * unit;
  const fields = activeCustomFields(content);
  const baseHeightUnits = 204 + fields.length * 27;
  const constraint = Math.min(
    1,
    ((state.layoutWidth ?? width) - margin * 2) / (560 * unit),
    (height - margin * 2) / (baseHeightUnits * unit),
  );
  const s = unit * Math.max(0.1, constraint);
  const w = 560 * s;
  const h = baseHeightUnits * s;
  const { x, y } = resolveOrigin(width, height, w, h, margin, "bottom-left", style.position);
  const mode: FreeBackdrop = style.freeBackdrop;
  const hasPanel = mode !== "none";
  const isPaper = mode === "paper";
  const theme = hasPanel
    ? textTheme(style.panelColor)
    : {
        primary: "#FFFFFF",
        secondary: "rgba(255, 255, 255, 0.84)",
        muted: "rgba(255, 255, 255, 0.64)",
        border: "rgba(255, 255, 255, 0.17)",
        light: false,
      };

  ctx.save();
  ctx.globalAlpha = style.opacity;
  if (hasPanel) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
    ctx.shadowBlur = 24 * s;
    ctx.shadowOffsetY = 10 * s;
    roundedRect(ctx, x, y, w, h, 18 * s);
    ctx.fillStyle = withAlpha(style.panelColor, isPaper ? 0.97 : 0.86);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.stroke();
    if (isPaper && style.paperTexture) {
      drawPaperTexture(ctx, x, y, w, h, 18 * s, s);
    }
  } else {
    ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
    ctx.shadowBlur = 16 * s;
    ctx.shadowOffsetY = 4 * s;
  }

  roundedRect(ctx, x + 26 * s, y + 26 * s, 6 * s, h - 52 * s, 3 * s);
  ctx.fillStyle = style.accent;
  ctx.fill();
  if (!hasPanel) ctx.shadowColor = "transparent";

  const contentX = x + 52 * s;
  drawText(ctx, content.eyebrow || "MY MOMENT", contentX, y + 37 * s, {
    size: 14 * s,
    maxWidth: w * 0.54,
    weight: 750,
    family: fieldFamily(style, "eyebrow"),
    color: fieldColor(style, "eyebrow"),
  });
  if (content.weather.trim()) {
    drawText(ctx, content.weather.trim(), x + w - 26 * s, y + 37 * s, {
      size: 13 * s,
      maxWidth: w * 0.33,
      weight: 650,
      family: fieldFamily(style, "weather"),
      color: fieldColor(style, "weather"),
      align: "right",
    });
  }

  if (!hasPanel) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
    ctx.shadowBlur = 16 * s;
    ctx.shadowOffsetY = 4 * s;
  }
  drawText(ctx, content.title || "未命名场景", contentX, y + 84 * s, {
    size: 37 * s,
    maxWidth: w - 82 * s,
    weight: 720,
    family: fieldFamily(style, "title"),
    color: fieldColor(style, "title"),
  });
  drawSegments(
    ctx,
    [
      fieldSegment(style, "date", dateWithWeekday(content.date)),
      fieldSegment(style, "date", "  ·  "),
      fieldSegment(style, "time", timeLabel(content.time)),
    ],
    contentX,
    y + 134 * s,
    {
      size: 19 * s,
      maxWidth: w - 82 * s,
      weight: 650,
    },
  );
  drawText(ctx, content.location || "未填写地点", contentX, y + 174 * s, {
    size: 17 * s,
    maxWidth: w - 82 * s,
    weight: 550,
    family: fieldFamily(style, "location"),
    color: fieldColor(style, "location"),
  });
  drawCustomRows(ctx, style, fields, contentX, y + 201 * s, 27 * s, s, w - 82 * s, {
    accent: style.accent,
    size: 16,
  });
  ctx.restore();
  return { x, y, width: w, height: h };
}

function drawCredentials(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState,
) {
  const { signature, verification, style } = state;
  if (!signature?.enabled && !verification?.enabled) return;
  const unit = scaledUnit(width, height, style);
  const family = fieldFamily(style, "title");
  const margin = 34 * unit;
  let bottom = height - margin;

  ctx.save();
  ctx.globalAlpha = style.opacity;
  ctx.textBaseline = "alphabetic";

  if (verification?.enabled) {
    const line = verificationLine(verification);
    ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
    ctx.shadowBlur = 9 * unit;
    ctx.shadowOffsetY = 2 * unit;
    drawText(ctx, line, width - margin, bottom, {
      size: 14 * unit,
      minSize: 9 * unit,
      maxWidth: Math.min(width - margin * 2, 620 * unit),
      weight: 550,
      family,
      color: "rgba(255, 255, 255, 0.92)",
      align: "right",
    });
    bottom -= 23 * unit;
  }

  if (signature?.enabled) {
    const title = signature.label.trim() || "水印相机";
    const tag = signature.tag.trim() || "真实时间";
    const titleFamily = fontFamilyStack(signature.labelFont, family);
    const tagFamily = fontFamilyStack(signature.tagFont, family);
    const titleSize = 31 * unit;
    setFont(ctx, titleSize, 720, titleFamily);
    const titleWidth = Math.min(width * 0.48, ctx.measureText(title).width);
    setFont(ctx, 14 * unit, 720, tagFamily);
    const tagNaturalWidth = Math.max(76 * unit, ctx.measureText(tag).width + 25 * unit);
    const blockWidth = Math.max(
      202 * unit,
      titleWidth + 42 * unit,
      tagNaturalWidth + 26 * unit,
    );
    const blockHeight = 88 * unit;
    const x = width - margin - blockWidth;
    const y = bottom - blockHeight;

    ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = 14 * unit;
    ctx.shadowOffsetY = 4 * unit;
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.arc(
        x + blockWidth / 2 + (index - 1) * 11 * unit,
        y + 7 * unit,
        2.3 * unit,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = style.accent;
      ctx.fill();
    }
    drawText(ctx, title, x + blockWidth / 2, y + 43 * unit, {
      size: titleSize,
      maxWidth: blockWidth - 20 * unit,
      weight: 720,
      family: titleFamily,
      color: "#FFFFFF",
      align: "center",
    });

    ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
    ctx.shadowBlur = 8 * unit;
    ctx.shadowOffsetY = 3 * unit;
    setFont(ctx, 14 * unit, 720, tagFamily);
    const tagWidth = Math.min(
      blockWidth - 26 * unit,
      Math.max(76 * unit, ctx.measureText(tag).width + 25 * unit),
    );
    const tagX = x + (blockWidth - tagWidth) / 2;
    const tagY = y + 54 * unit;
    roundedRect(ctx, tagX, tagY, tagWidth, 29 * unit, 5 * unit);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    drawText(ctx, tag, x + blockWidth / 2, tagY + 20 * unit, {
      size: 14 * unit,
      maxWidth: tagWidth - 12 * unit,
      weight: 720,
      family: tagFamily,
      color: "#172027",
      align: "center",
    });
  }
  ctx.restore();
}

export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  templateId: TemplateId,
  state: RenderState,
): Box {
  const reservedWidth = state.style.position
    ? 0
    : reservedCredentialWidth(ctx, width, height, state);
  const unit = scaledUnit(width, height, state.style);
  const layoutWidth =
    reservedWidth > 0
      ? Math.max(width * 0.36, width - reservedWidth - 100 * unit)
      : width;
  const layoutState: RenderState = { ...state, layoutWidth };
  let box: Box;
  if (templateId === "work") box = drawWork(ctx, width, height, layoutState);
  else if (templateId === "project") box = drawProject(ctx, width, height, layoutState);
  else if (templateId === "duty") box = drawDuty(ctx, width, height, layoutState);
  else if (templateId === "attendance") box = drawAttendance(ctx, width, height, layoutState);
  else if (templateId === "onsite") box = drawOnsite(ctx, width, height, layoutState);
  else if (templateId === "digital") box = drawDigital(ctx, width, height, layoutState);
  else if (templateId === "bigtime") box = drawBigTime(ctx, width, height, layoutState);
  else if (templateId === "timecode") box = drawTimecode(ctx, width, height, layoutState);
  else if (templateId === "custommark") box = drawCustomMark(ctx, width, height, layoutState);
  else if (templateId === "city") box = drawCity(ctx, width, height, layoutState);
  else if (templateId === "postcard") box = drawPostcard(ctx, width, height, layoutState);
  else if (templateId === "free") box = drawFree(ctx, width, height, layoutState);
  else box = drawField(ctx, width, height, layoutState);
  drawCredentials(ctx, width, height, state);
  return box;
}
