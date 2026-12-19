import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { drawWatermark } from "../renderer";
import { cloneFieldStyles, type TemplateMeta } from "../templates";
import type { WatermarkContent, WatermarkStyle } from "../types";

interface TemplateThumbProps {
  template: TemplateMeta;
  image: HTMLImageElement | null;
  content: WatermarkContent;
  selected: boolean;
  onSelect: () => void;
}

export function TemplateThumb({
  template,
  image,
  content,
  selected,
  onSelect,
}: TemplateThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const width = 320;
    const height = 200;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;
    const scale = Math.max(width / imageWidth, height / imageHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    const sourceX = (imageWidth - sourceWidth) / 2;
    const sourceY = (imageHeight - sourceHeight) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      width,
      height,
    );

    const style: WatermarkStyle = {
      scale: 1.08,
      opacity: 1,
      accent: template.defaultAccent,
      panelColor: template.defaultPanelColor,
      fieldStyles: cloneFieldStyles(template.defaultFieldStyles),
      freeBackdrop: "glass",
      paperTexture: true,
      position: null,
    };
    const previewCustom = template.defaultFieldStyles.custom;
    drawWatermark(ctx, width, height, template.id, {
      content: {
        ...content,
        eyebrow: content.eyebrow || template.shortName,
        customFields: content.customFields.map((field) => ({
          ...field,
          fontId: previewCustom.fontId,
          color: previewCustom.color,
          labelFontId: previewCustom.fontId,
          labelColor: previewCustom.color,
        })),
      },
      style,
    });
  }, [content, image, template]);

  return (
    <button
      type="button"
      className={"template-card" + (selected ? " is-selected" : "")}
      onClick={onSelect}
      title={template.description}
      aria-pressed={selected}
      data-template={template.id}
    >
      <span className="template-art" aria-hidden="true">
        <canvas ref={canvasRef} className="template-canvas" />
      </span>
      <span className="template-name">
        {template.name}
        {selected && <Check size={13} strokeWidth={2.6} aria-hidden="true" />}
      </span>
    </button>
  );
}
