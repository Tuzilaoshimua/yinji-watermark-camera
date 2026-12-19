import { invoke } from "@tauri-apps/api/core";
import { drawWatermark } from "./renderer";
import type {
  ExportFormat,
  SignatureStampState,
  TemplateId,
  VerificationState,
  WatermarkContent,
  WatermarkStyle,
} from "./types";

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("浏览器未能生成导出图片"));
      },
      mimeType,
      quality,
    );
  });
}

export async function renderExportBlob(options: {
  image: HTMLImageElement;
  templateId: TemplateId;
  content: WatermarkContent;
  style: WatermarkStyle;
  signature: SignatureStampState;
  verification: VerificationState;
  format: ExportFormat;
  quality: number;
}): Promise<Blob> {
  const {
    image,
    templateId,
    content,
    style,
    signature,
    verification,
    format,
    quality,
  } = options;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前设备无法创建图片画布");

  if (format === "jpeg") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  drawWatermark(ctx, width, height, templateId, {
    content,
    style,
    signature,
    verification,
  });

  const mimeType = format === "png" ? "image/png" : "image/jpeg";
  const normalizedQuality = format === "png" ? 1 : Math.min(1, Math.max(0.5, quality / 100));
  return canvasToBlob(canvas, mimeType, normalizedQuality);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取导出图片失败"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(blob);
  });
}

function browserDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 3000);
}

function isTauriRuntime(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

export async function saveExportBlob(blob: Blob, filename: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    browserDownload(blob, filename);
    return filename;
  }

  const dataBase64 = await blobToBase64(blob);
  const savedPath = await invoke<string | null>("save_export", {
    suggestedName: filename,
    dataBase64,
  });
  return savedPath;
}
