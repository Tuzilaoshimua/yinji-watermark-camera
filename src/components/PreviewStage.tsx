import {
  FileImage,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Move,
  UploadCloud,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { drawWatermark } from "../renderer";
import type {
  Box,
  SignatureStampState,
  TemplateId,
  VerificationState,
  WatermarkContent,
  WatermarkStyle,
} from "../types";

export interface LoadedImage {
  element: HTMLImageElement;
  name: string;
  width: number;
  height: number;
  objectUrl?: string;
  isDemo: boolean;
}

interface PreviewStageProps {
  image: LoadedImage | null;
  imageLoading: boolean;
  templateId: TemplateId;
  content: WatermarkContent;
  style: WatermarkStyle;
  signature: SignatureStampState;
  verification: VerificationState;
  draggingFile: boolean;
  onChooseImage: () => void;
  onPositionChange: (position: { x: number; y: number } | null) => void;
  onDragEnter: (event: ReactDragEvent) => void;
  onDragLeave: (event: ReactDragEvent) => void;
  onDragOver: (event: ReactDragEvent) => void;
  onDrop: (event: ReactDragEvent) => void;
}

interface DragState {
  pointerId: number;
  startPointerX: number;
  startPointerY: number;
  startBoxX: number;
  startBoxY: number;
  boxWidth: number;
  boxHeight: number;
  canvasWidth: number;
  canvasHeight: number;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function PreviewStage({
  image,
  imageLoading,
  templateId,
  content,
  style,
  signature,
  verification,
  draggingFile,
  onChooseImage,
  onPositionChange,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
}: PreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<Box | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [hoveringWatermark, setHoveringWatermark] = useState(false);
  const [draggingWatermark, setDraggingWatermark] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) {
      boxRef.current = null;
      return;
    }

    const sourceWidth = image.width;
    const sourceHeight = image.height;
    const previewScale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
    const previewWidth = Math.max(1, Math.round(sourceWidth * previewScale));
    const previewHeight = Math.max(1, Math.round(sourceHeight * previewScale));
    if (canvas.width !== previewWidth) canvas.width = previewWidth;
    if (canvas.height !== previewHeight) canvas.height = previewHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, previewWidth, previewHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image.element, 0, 0, previewWidth, previewHeight);
    boxRef.current = drawWatermark(ctx, previewWidth, previewHeight, templateId, {
      content,
      style,
      signature,
      verification,
    });
  }, [image, templateId, content, style, signature, verification]);

  function pointOnCanvas(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function isInsideWatermark(point: { x: number; y: number } | null) {
    const box = boxRef.current;
    if (!point || !box) return false;
    return (
      point.x >= box.x &&
      point.x <= box.x + box.width &&
      point.y >= box.y &&
      point.y <= box.y + box.height
    );
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    const point = pointOnCanvas(event);
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!point || !box || !canvas || !isInsideWatermark(point)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startPointerX: point.x,
      startPointerY: point.y,
      startBoxX: box.x,
      startBoxY: box.y,
      boxWidth: box.width,
      boxHeight: box.height,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
    };
    setDraggingWatermark(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const point = pointOnCanvas(event);
    if (!point) return;
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      setHoveringWatermark(isInsideWatermark(point));
      return;
    }

    const deltaX = point.x - drag.startPointerX;
    const deltaY = point.y - drag.startPointerY;
    const maxX = Math.max(0, drag.canvasWidth - drag.boxWidth);
    const maxY = Math.max(0, drag.canvasHeight - drag.boxHeight);
    const nextX = clamp(drag.startBoxX + deltaX, 0, maxX);
    const nextY = clamp(drag.startBoxY + deltaY, 0, maxY);
    onPositionChange({
      x: nextX / drag.canvasWidth,
      y: nextY / drag.canvasHeight,
    });
  }

  function finishDragging(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingWatermark(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const stageClasses = [
    "preview-stage",
    draggingFile ? "is-file-dragging" : "",
    draggingWatermark ? "is-watermark-dragging" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main
      className={stageClasses}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      data-testid="preview-stage"
    >
      <div className="stage-meta">
        <div className="file-chip" title={image?.name ?? "等待导入图片"}>
          <FileImage size={15} aria-hidden="true" />
          <span className="file-chip-name">{image?.name ?? "尚未选择图片"}</span>
          {image && (
            <span className="file-chip-dimensions">
              {image.width} × {image.height}
            </span>
          )}
        </div>
        <div className="stage-actions">
          {style.position && (
            <span className="status-chip" data-testid="moved-badge">
              <Move size={13} aria-hidden="true" />
              位置已调整
            </span>
          )}
          <button
            type="button"
            className="button button-quiet button-compact"
            onClick={onChooseImage}
            title="导入另一张图片（Ctrl+O）"
          >
            <ImagePlus size={16} aria-hidden="true" />
            更换图片
          </button>
        </div>
      </div>

      <div className="canvas-well">
        {imageLoading && (
          <div className="stage-empty" role="status">
            <LoaderCircle className="spin" size={28} aria-hidden="true" />
            <span>正在打开图片</span>
          </div>
        )}

        {!imageLoading && !image && (
          <button type="button" className="stage-empty stage-empty-button" onClick={onChooseImage}>
            <span className="empty-icon">
              <UploadCloud size={28} aria-hidden="true" />
            </span>
            <strong>导入一张图片</strong>
            <span>JPG、PNG、WebP</span>
          </button>
        )}

        {image && (
          <canvas
            ref={canvasRef}
            className={
              "photo-canvas" +
              (hoveringWatermark ? " can-drag-watermark" : "") +
              (draggingWatermark ? " is-dragging-watermark" : "")
            }
            aria-label="图片与水印实时预览"
            data-testid="photo-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDragging}
            onPointerCancel={finishDragging}
            onPointerLeave={() => {
              if (!dragRef.current) setHoveringWatermark(false);
            }}
            onDoubleClick={() => onPositionChange(null)}
            title="拖动水印调整位置，双击恢复默认位置"
          />
        )}
      </div>

      {draggingFile && (
        <div className="drop-overlay">
          <span className="drop-icon">
            <UploadCloud size={30} aria-hidden="true" />
          </span>
          <strong>松开以导入图片</strong>
        </div>
      )}

      <div className="stage-footer" aria-hidden="true">
        <span>
          <MapPin size={13} />
          水印图层
        </span>
        <i />
        <span>原图单独保留</span>
      </div>
    </main>
  );
}
