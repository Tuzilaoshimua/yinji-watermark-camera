import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock3,
  CloudSun,
  Copy,
  Download,
  Fingerprint,
  Image as ImageIcon,
  Layers3,
  LoaderCircle,
  MapPin,
  Minus,
  Move,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
} from "react";
import demoPhotoUrl from "./assets/demo-city.jpg";
import { PreviewStage, type LoadedImage } from "./components/PreviewStage";
import { TemplateThumb } from "./components/TemplateThumb";
import { renderExportBlob, saveExportBlob } from "./export";
import {
  currentContent,
  safeExportBase,
  stripExtension,
  updateClock,
} from "./formatters";
import {
  ACCENT_SWATCHES,
  FIELD_STYLE_KEYS,
  FONT_OPTIONS,
  PANEL_SWATCHES,
  TEMPLATES,
  TEXT_SWATCHES,
  cloneFieldStyles,
  fontOption,
  templateMeta,
} from "./templates";
import type {
  CustomField,
  ExportFormat,
  FieldTextStyle,
  FieldTextStyles,
  FontId,
  FreeBackdrop,
  ProjectSettings,
  SignatureStampState,
  TemplateId,
  VerificationState,
  WatermarkContent,
  WatermarkFieldKey,
  WatermarkStyle,
} from "./types";
import {
  buildFontChoices,
  FALLBACK_SYSTEM_FONTS,
  isTauriRuntime,
  loadSystemFonts,
} from "./systemFonts";
import { createVerification, regenerateVerification } from "./verification";

const STORAGE_KEY = "yinji-watermark-project-v1";
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

interface StoredCustomField {
  id?: unknown;
  label?: unknown;
  value?: unknown;
  fontId?: unknown;
  color?: unknown;
  labelFontId?: unknown;
  labelColor?: unknown;
}

function isKnownFont(value: unknown): value is FontId {
  return FONT_OPTIONS.some((font) => font.id === value);
}

function validColor(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR_PATTERN.test(value)
    ? value
    : fallback;
}

function defaultProject(): ProjectSettings {
  const defaults = templateMeta("field");
  return {
    templateId: "field",
    content: currentContent(),
    style: {
      scale: 1,
      opacity: 0.96,
      accent: defaults.defaultAccent,
      panelColor: defaults.defaultPanelColor,
      fieldStyles: cloneFieldStyles(defaults.defaultFieldStyles),
      freeBackdrop: "glass",
      paperTexture: true,
      position: null,
    },
    signature: {
      enabled: true,
      label: "水印相机",
      tag: "真实时间",
      labelFont: "Microsoft YaHei UI",
      tagFont: "Microsoft YaHei UI",
    },
    verification: createVerification(true),
    format: "jpeg",
    quality: 92,
    outputName: "城市傍晚-合成专用",
  };
}

function readStoredProject(): ProjectSettings {
  const fallback = defaultProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const stored = JSON.parse(raw) as Partial<ProjectSettings>;
    const templateId = TEMPLATES.some((item) => item.id === stored.templateId)
      ? (stored.templateId as TemplateId)
      : fallback.templateId;
    const templateDefaults = templateMeta(templateId);
    const storedStyle = (stored.style ?? {}) as Partial<WatermarkStyle> & {
      fontId?: unknown;
    };
    const storedContent = (stored.content ?? {}) as Partial<WatermarkContent>;
    const legacyFontId = isKnownFont(storedStyle.fontId)
      ? storedStyle.fontId
      : null;
    const storedFieldStyles = (storedStyle.fieldStyles ?? {}) as Partial<
      Record<WatermarkFieldKey, Partial<FieldTextStyle>>
    >;
    const fieldStyles = FIELD_STYLE_KEYS.reduce((result, key) => {
      const templateDefault = templateDefaults.defaultFieldStyles[key];
      const saved = storedFieldStyles[key];
      result[key] = {
        fontId: isKnownFont(saved?.fontId)
          ? saved.fontId
          : (legacyFontId ?? templateDefault.fontId),
        color: validColor(saved?.color, templateDefault.color),
      };
      return result;
    }, {} as FieldTextStyles);
    const customDefaults = fieldStyles.custom;
    const storedCustomFields: StoredCustomField[] = Array.isArray(
      storedContent.customFields,
    )
      ? (storedContent.customFields as StoredCustomField[])
      : [];
    const customFields: CustomField[] = storedCustomFields
      .filter(
        (field) =>
          Boolean(field) &&
          typeof field.id === "string" &&
          typeof field.label === "string" &&
          typeof field.value === "string",
      )
      .slice(0, 6)
      .map((field) => {
        const fontId = isKnownFont(field.fontId)
          ? field.fontId
          : customDefaults.fontId;
        const color = validColor(field.color, customDefaults.color);
        return {
          id: field.id as string,
          label: field.label as string,
          value: field.value as string,
          fontId,
          color,
          labelFontId: isKnownFont(field.labelFontId)
            ? field.labelFontId
            : fontId,
          labelColor: validColor(field.labelColor, color),
        };
      });
    const validPosition =
      storedStyle.position &&
      typeof storedStyle.position.x === "number" &&
      typeof storedStyle.position.y === "number"
        ? storedStyle.position
        : null;
    const storedSignature = (stored.signature ?? {}) as Partial<SignatureStampState>;
    const storedVerification = (stored.verification ??
      {}) as Partial<VerificationState>;
    const title =
      typeof storedContent.title === "string" && storedContent.title.trim()
        ? storedContent.title
        : fallback.content.title;
    return {
      templateId,
      content: { ...fallback.content, ...storedContent, title, customFields },
      style: {
        ...fallback.style,
        ...storedStyle,
        accent:
          typeof storedStyle.accent === "string"
            ? storedStyle.accent
            : templateDefaults.defaultAccent,
        panelColor:
          typeof storedStyle.panelColor === "string" &&
          HEX_COLOR_PATTERN.test(storedStyle.panelColor)
            ? storedStyle.panelColor
            : templateDefaults.defaultPanelColor,
        fieldStyles,
        freeBackdrop: ["glass", "paper", "none"].includes(
          String(storedStyle.freeBackdrop),
        )
          ? (storedStyle.freeBackdrop as FreeBackdrop)
          : "glass",
        paperTexture:
          typeof storedStyle.paperTexture === "boolean"
            ? storedStyle.paperTexture
            : true,
        position: validPosition,
      },
      signature: {
        enabled:
          typeof storedSignature.enabled === "boolean"
            ? storedSignature.enabled
            : fallback.signature.enabled,
        label:
          typeof storedSignature.label === "string"
            ? storedSignature.label
            : fallback.signature.label,
        tag:
          typeof storedSignature.tag === "string"
            ? storedSignature.tag
            : fallback.signature.tag,
        labelFont:
          typeof storedSignature.labelFont === "string" &&
          storedSignature.labelFont.trim()
            ? storedSignature.labelFont
            : fallback.signature.labelFont,
        tagFont:
          typeof storedSignature.tagFont === "string" &&
          storedSignature.tagFont.trim()
            ? storedSignature.tagFont
            : fallback.signature.tagFont,
      },
      verification: {
        enabled:
          typeof storedVerification.enabled === "boolean"
            ? storedVerification.enabled
            : fallback.verification.enabled,
        code:
          typeof storedVerification.code === "string" &&
          storedVerification.code.length > 0
            ? storedVerification.code
            : fallback.verification.code,
      },
      format: stored.format === "png" ? "png" : "jpeg",
      quality:
        typeof stored.quality === "number"
          ? Math.min(100, Math.max(60, stored.quality))
          : fallback.quality,
      outputName:
        typeof stored.outputName === "string" && stored.outputName.trim()
          ? stored.outputName
          : fallback.outputName,
    };
  } catch {
    return fallback;
  }
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("图片无法解码"));
    image.src = url;
  });
}

function isSupportedFile(file: File) {
  const mimeTypes = ["image/jpeg", "image/png", "image/webp"];
  return (
    mimeTypes.includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name)
  );
}

interface ToastState {
  message: string;
  kind: "success" | "error";
}

interface RangeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: RangeControlProps) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="range-control">
      <span className="range-heading">
        <span>{label}</span>
        <output>{display}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ "--range-fill": fill + "%" } as CSSProperties}
      />
    </label>
  );
}

interface TextStyleButtonProps {
  id: string;
  label: string;
  fontId: FontId;
  color: string;
  open: boolean;
  onToggle: () => void;
}

function TextStyleButton({
  id,
  label,
  fontId,
  color,
  open,
  onToggle,
}: TextStyleButtonProps) {
  return (
    <button
      type="button"
      className={"field-style-button" + (open ? " is-open" : "")}
      onClick={onToggle}
      title={
        label + " · " + fontOption(fontId).name + " · " + color.toUpperCase()
      }
      aria-label={"设置" + label + "字体和颜色"}
      aria-expanded={open}
      aria-controls={"field-style-panel-" + id}
      data-testid={"field-style-" + id}
      data-font={fontId}
      data-color={color}
    >
      <Type size={14} aria-hidden="true" />
      <span
        className="field-style-color"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
    </button>
  );
}

interface TextStylePanelProps {
  id: string;
  label: string;
  fontId: FontId;
  color: string;
  onFontChange: (fontId: FontId) => void;
  onColorChange: (color: string) => void;
}

function TextStylePanel({
  id,
  label,
  fontId,
  color,
  onFontChange,
  onColorChange,
}: TextStylePanelProps) {
  return (
    <div
      className="field-style-panel"
      id={"field-style-panel-" + id}
      data-testid={"field-style-panel-" + id}
    >
      <label className="field-style-font">
        <span className="field-style-caption">字体</span>
        <select
          className="select-input field-font-select"
          value={fontId}
          onChange={(event) => onFontChange(event.target.value as FontId)}
          aria-label={label + "字体"}
          data-testid={"field-font-" + id}
        >
          {FONT_OPTIONS.map((font) => (
            <option key={font.id} value={font.id}>
              {font.name} · {font.note}
            </option>
          ))}
        </select>
      </label>
      <div className="field-style-colors">
        <span className="field-style-caption">
          颜色 <code>{color.toUpperCase()}</code>
        </span>
        <div className="field-color-swatches">
          {TEXT_SWATCHES.map((swatch) => {
            const selected = color.toUpperCase() === swatch.toUpperCase();
            return (
              <button
                key={swatch}
                type="button"
                className={"field-color-swatch" + (selected ? " is-selected" : "")}
                style={{ backgroundColor: swatch }}
                onClick={() => onColorChange(swatch)}
                title={"使用颜色 " + swatch.toUpperCase()}
                aria-label={label + "使用颜色 " + swatch.toUpperCase()}
                aria-pressed={selected}
              />
            );
          })}
          <label
            className="field-color-swatch field-color-custom"
            title="自定义颜色"
          >
            <input
              type="color"
              value={color}
              onChange={(event) => onColorChange(event.target.value)}
              aria-label={"自定义" + label + "颜色"}
              data-testid={"field-color-" + id}
            />
            <Plus size={11} aria-hidden="true" />
          </label>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [project, setProject] = useState<ProjectSettings>(readStoredProject);
  const [styleEditor, setStyleEditor] = useState<string | null>(null);
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [systemFonts, setSystemFonts] = useState<string[]>(FALLBACK_SYSTEM_FONTS);
  const [fontsFromSystem, setFontsFromSystem] = useState(false);
  const [windowMaximized, setWindowMaximized] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);

  const showToast = useCallback((message: string, kind: ToastState["kind"]) => {
    setToast({ message, kind });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    let active = true;
    void loadSystemFonts().then((result) => {
      if (!active) return;
      setSystemFonts(result.fonts);
      setFontsFromSystem(result.fromSystem);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let stopListening: (() => void) | undefined;
    const appWindow = getCurrentWindow();
    const syncMaximized = async () => {
      try {
        const maximized = await appWindow.isMaximized();
        if (active) setWindowMaximized(maximized);
      } catch {
        // 浏览器预览没有原生窗口状态。
      }
    };
    void syncMaximized();
    void appWindow
      .onResized(() => {
        void syncMaximized();
      })
      .then((stop) => {
        if (active) stopListening = stop;
        else stop();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      stopListening?.();
    };
  }, []);

  const controlWindow = async (
    action: "minimize" | "toggleMaximize" | "close",
  ) => {
    if (!isTauriRuntime()) return;
    try {
      const appWindow = getCurrentWindow();
      if (action === "minimize") await appWindow.minimize();
      if (action === "toggleMaximize") {
        await appWindow.toggleMaximize();
        setWindowMaximized(await appWindow.isMaximized());
      }
      if (action === "close") await appWindow.close();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showToast("窗口操作失败：" + message, "error");
    }
  };

  useEffect(() => {
    let active = true;
    const element = new Image();
    element.decoding = "async";
    element.onload = () => {
      if (!active) return;
      setImage({
        element,
        name: "城市傍晚 · 示例照片",
        width: element.naturalWidth,
        height: element.naturalHeight,
        isDemo: true,
      });
      setImageLoading(false);
    };
    element.onerror = () => {
      if (!active) return;
      setImageLoading(false);
      showToast("示例图片加载失败，请直接导入本地图片", "error");
    };
    element.src = demoPhotoUrl;
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Local storage is optional; editing and export still work without it.
    }
  }, [project]);

  useEffect(() => {
    return () => {
      if (image?.objectUrl) URL.revokeObjectURL(image.objectUrl);
    };
  }, [image]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const preventFileDrop = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    window.addEventListener("dragover", preventFileDrop);
    window.addEventListener("drop", preventFileDrop);
    return () => {
      window.removeEventListener("dragover", preventFileDrop);
      window.removeEventListener("drop", preventFileDrop);
    };
  }, []);

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const file = Array.from(files)[0];
      if (!file) return;
      if (!isSupportedFile(file)) {
        showToast("目前支持 JPG、PNG 和 WebP 图片", "error");
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        showToast("图片超过 100 MB，请压缩后再导入", "error");
        return;
      }

      setImporting(true);
      setImageLoading(true);
      const objectUrl = URL.createObjectURL(file);
      try {
        const element = await loadImageElement(objectUrl);
        setImage({
          element,
          name: file.name,
          width: element.naturalWidth,
          height: element.naturalHeight,
          objectUrl,
          isDemo: false,
        });
        setProject((previous) => ({
          ...previous,
          outputName: stripExtension(file.name) + "-合成专用",
        }));
        showToast("图片已导入，水印仍可继续编辑", "success");
      } catch {
        URL.revokeObjectURL(objectUrl);
        showToast("图片无法打开，请尝试另一张 JPG、PNG 或 WebP 图片", "error");
      } finally {
        setImporting(false);
        setImageLoading(false);
      }
    },
    [showToast],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void importFiles(event.target.files);
    event.target.value = "";
  };

  const handleDragEnter = (event: ReactDragEvent) => {
    event.preventDefault();
    if (!event.dataTransfer.types.includes("Files")) return;
    dragDepthRef.current += 1;
    setDraggingFile(true);
  };

  const handleDragLeave = (event: ReactDragEvent) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFile(false);
  };

  const handleDragOver = (event: ReactDragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDrop = (event: ReactDragEvent) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFile(false);
    if (event.dataTransfer.files.length) void importFiles(event.dataTransfer.files);
  };

  const updateContent = <K extends keyof WatermarkContent>(
    key: K,
    value: WatermarkContent[K],
  ) => {
    setProject((previous) => ({
      ...previous,
      content: { ...previous.content, [key]: value },
    }));
  };

  const updateStyle = (patch: Partial<WatermarkStyle>) => {
    setProject((previous) => ({
      ...previous,
      style: { ...previous.style, ...patch },
    }));
  };

  const updateFieldStyle = (
    key: WatermarkFieldKey,
    patch: Partial<FieldTextStyle>,
  ) => {
    setProject((previous) => ({
      ...previous,
      style: {
        ...previous.style,
        fieldStyles: {
          ...previous.style.fieldStyles,
          [key]: { ...previous.style.fieldStyles[key], ...patch },
        },
      },
    }));
  };

  const toggleStyleEditor = (id: string) => {
    setStyleEditor((current) => (current === id ? null : id));
  };

  const resetCustomFieldStyles = (
    fields: CustomField[],
    style: FieldTextStyle,
  ): CustomField[] =>
    fields.map((field) => ({
      ...field,
      fontId: style.fontId,
      color: style.color,
      labelFontId: style.fontId,
      labelColor: style.color,
    }));

  const addCustomField = () => {
    setProject((previous) => {
      if (previous.content.customFields.length >= 6) return previous;
      const base = previous.style.fieldStyles.custom;
      const field: CustomField = {
        id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
        label: "",
        value: "",
        fontId: base.fontId,
        color: base.color,
        labelFontId: base.fontId,
        labelColor: base.color,
      };
      return {
        ...previous,
        content: {
          ...previous.content,
          customFields: [...previous.content.customFields, field],
        },
      };
    });
  };

  const updateCustomField = (
    id: string,
    patch: Partial<
      Pick<
        CustomField,
        "label" | "value" | "fontId" | "color" | "labelFontId" | "labelColor"
      >
    >,
  ) => {
    setProject((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        customFields: previous.content.customFields.map((field) =>
          field.id === id ? { ...field, ...patch } : field,
        ),
      },
    }));
  };

  const removeCustomField = (id: string) => {
    setStyleEditor((current) =>
      current && current.includes(id) ? null : current,
    );
    setProject((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        customFields: previous.content.customFields.filter(
          (field) => field.id !== id,
        ),
      },
    }));
  };

  const selectTemplate = (templateId: TemplateId) => {
    const defaults = templateMeta(templateId);
    setProject((previous) => {
      const fieldStyles = cloneFieldStyles(defaults.defaultFieldStyles);
      return {
        ...previous,
        templateId,
        content: {
          ...previous.content,
          customFields: resetCustomFieldStyles(
            previous.content.customFields,
            fieldStyles.custom,
          ),
        },
        style: {
          ...previous.style,
          accent: defaults.defaultAccent,
          panelColor: defaults.defaultPanelColor,
          fieldStyles,
          position: null,
        },
      };
    });
  };

  const resetStyle = () => {
    const defaults = templateMeta("field");
    setProject((previous) => {
      const fieldStyles = cloneFieldStyles(defaults.defaultFieldStyles);
      return {
        ...previous,
        templateId: "field",
        content: {
          ...previous.content,
          customFields: resetCustomFieldStyles(
            previous.content.customFields,
            fieldStyles.custom,
          ),
        },
        style: {
          scale: 1,
          opacity: 0.96,
          accent: defaults.defaultAccent,
          panelColor: defaults.defaultPanelColor,
          fieldStyles,
          freeBackdrop: "glass",
          paperTexture: true,
          position: null,
        },
        format: "jpeg",
        quality: 92,
      };
    });
    showToast("模板与外观已恢复默认", "success");
  };

  const fillCurrentTime = () => {
    setProject((previous) => {
      const fresh = updateClock(previous.content);
      return {
        ...previous,
        content: { ...previous.content, date: fresh.date, time: fresh.time },
      };
    });
  };

  const updateSignature = (patch: Partial<SignatureStampState>) => {
    setProject((previous) => ({
      ...previous,
      signature: { ...previous.signature, ...patch },
    }));
  };

  const updateVerification = (patch: Partial<VerificationState>) => {
    setProject((previous) => ({
      ...previous,
      verification: { ...previous.verification, ...patch },
    }));
  };

  const regenerateCode = () => {
    setProject((previous) => ({
      ...previous,
      verification: regenerateVerification(previous.verification),
    }));
    showToast("已生成新的防伪编号", "success");
  };

  const handleExport = useCallback(async () => {
    if (!image || exporting) return;
    setExporting(true);
    try {
      const format = project.format;
      const blob = await renderExportBlob({
        image: image.element,
        templateId: project.templateId,
        content: project.content,
        style: project.style,
        signature: project.signature,
        verification: project.verification,
        format,
        quality: project.quality,
      });
      const extension = format === "png" ? "png" : "jpg";
      const baseName = safeExportBase(stripExtension(project.outputName));
      const filename = baseName + "." + extension;
      const savedPath = await saveExportBlob(blob, filename);
      if (savedPath) {
        const isBrowserDownload = savedPath === filename;
        showToast(
          isBrowserDownload ? "图片已导出到浏览器下载目录" : "图片已导出：" + savedPath,
          "success",
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showToast("导出失败：" + message, "error");
    } finally {
      setExporting(false);
    }
  }, [exporting, image, project, showToast]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "o") {
        event.preventDefault();
        fileInputRef.current?.click();
      }
      if (key === "e") {
        event.preventDefault();
        void handleExport();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [handleExport]);

  const currentTemplate = templateMeta(project.templateId);
  const isCustomFree = project.templateId === "free";
  const textureAvailable =
    project.templateId === "postcard" ||
    (project.templateId === "free" && project.style.freeBackdrop === "paper");
  const effectiveCorner =
    project.templateId === "postcard" &&
    (project.signature.enabled || project.verification.enabled) &&
    !project.style.position
      ? "左下角"
      : currentTemplate.defaultCorner;
  const exportSuffix = project.format === "png" ? ".png" : ".jpg";
  const fieldStyles = project.style.fieldStyles;
  const signatureFontChoices = buildFontChoices(systemFonts, [
    project.signature.labelFont,
    project.signature.tagFont,
  ]);

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        className="visually-hidden"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        aria-label="选择本地图片"
        data-testid="file-input"
      />

      <header className="app-header" data-tauri-drag-region="true">
        <div className="brand" data-tauri-drag-region="true">
          <span className="brand-mark" aria-hidden="true">
            <Camera size={21} strokeWidth={2.2} />
          </span>
          <span className="brand-copy" data-tauri-drag-region="true">
            <strong>合成专用</strong>
            <small>· 水印相机</small>
          </span>
        </div>

        <div className="header-actions">
          <span className="local-status" title="图片只在本机内存中处理">
            <ShieldCheck size={15} aria-hidden="true" />
            仅在本机处理
          </span>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleExport()}
            disabled={!image || exporting}
            title="导出图片（Ctrl+E）"
            data-testid="export-button"
          >
            {exporting ? (
              <LoaderCircle className="spin" size={17} aria-hidden="true" />
            ) : (
              <Download size={17} aria-hidden="true" />
            )}
            {exporting ? "正在导出" : "导出图片"}
          </button>
          <div className="window-controls" aria-label="窗口控制">
            <button
              type="button"
              className="window-control"
              onClick={() => void controlWindow("minimize")}
              title="最小化"
              aria-label="最小化"
              data-testid="window-minimize"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="window-control"
              onClick={() => void controlWindow("toggleMaximize")}
              title={windowMaximized ? "还原" : "最大化"}
              aria-label={windowMaximized ? "还原窗口" : "最大化"}
              data-testid="window-maximize"
            >
              {windowMaximized ? (
                <Copy size={13} aria-hidden="true" />
              ) : (
                <Square size={13} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="window-control window-control-close"
              onClick={() => void controlWindow("close")}
              title="关闭"
              aria-label="关闭"
              data-testid="window-close"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div className="workspace">
        <aside className="side-panel left-panel" aria-label="模板与水印内容">
          <div className="panel-scroll">
            <section className="panel-section">
              <div className="section-heading">
                <div className="section-title">
                  <Layers3 size={17} aria-hidden="true" />
                  <h2>水印模板</h2>
                </div>
                <span className="section-count">{TEMPLATES.length} 款</span>
              </div>
              <div
                className="template-frame"
                role="region"
                aria-label="水印模板列表"
                tabIndex={0}
                data-testid="template-frame"
              >
                <div className="template-grid">
                  {TEMPLATES.map((template) => (
                    <TemplateThumb
                      key={template.id}
                      template={template}
                      image={image?.element ?? null}
                      content={project.content}
                      selected={project.templateId === template.id}
                      onSelect={() => selectTemplate(template.id)}
                    />
                  ))}
                </div>
              </div>
              <div className="template-note">
                <span
                  className="template-color-dot"
                  style={{ backgroundColor: project.style.accent }}
                />
                <span>{currentTemplate.description}</span>
              </div>
            </section>

            <section className="panel-section content-section">
              <div className="section-heading">
                <div className="section-title">
                  <Type size={17} aria-hidden="true" />
                  <h2>水印内容</h2>
                </div>
                <button
                  type="button"
                  className="inline-command"
                  onClick={fillCurrentTime}
                  title="使用当前日期与时间"
                >
                  <Clock3 size={14} aria-hidden="true" />
                  此刻
                </button>
              </div>

              <div className="form-stack">
                <div className="field-block">
                  <label className="field-label" htmlFor="eyebrow-input">
                    小标签
                  </label>
                  <div className="field-control">
                    <input
                      id="eyebrow-input"
                      className="text-input"
                      value={project.content.eyebrow}
                      onChange={(event) =>
                        updateContent("eyebrow", event.target.value)
                      }
                      maxLength={28}
                      placeholder="例如 CITY WALK"
                      data-testid="eyebrow-input"
                    />
                    <TextStyleButton
                      id="eyebrow"
                      label="小标签"
                      fontId={fieldStyles.eyebrow.fontId}
                      color={fieldStyles.eyebrow.color}
                      open={styleEditor === "eyebrow"}
                      onToggle={() => toggleStyleEditor("eyebrow")}
                    />
                  </div>
                  {styleEditor === "eyebrow" && (
                    <TextStylePanel
                      id="eyebrow"
                      label="小标签"
                      fontId={fieldStyles.eyebrow.fontId}
                      color={fieldStyles.eyebrow.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("eyebrow", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("eyebrow", { color })
                      }
                    />
                  )}
                </div>

                <div className="field-block">
                  <label className="field-label" htmlFor="title-input">
                    场景标题
                  </label>
                  <div className="field-control">
                    <textarea
                      id="title-input"
                      className="text-input title-textarea"
                      value={project.content.title}
                      onChange={(event) =>
                        updateContent("title", event.target.value)
                      }
                      maxLength={32}
                      rows={2}
                      placeholder="写下一句此刻的标题"
                      data-testid="title-input"
                    />
                    <TextStyleButton
                      id="title"
                      label="场景标题"
                      fontId={fieldStyles.title.fontId}
                      color={fieldStyles.title.color}
                      open={styleEditor === "title"}
                      onToggle={() => toggleStyleEditor("title")}
                    />
                  </div>
                  {styleEditor === "title" && (
                    <TextStylePanel
                      id="title"
                      label="场景标题"
                      fontId={fieldStyles.title.fontId}
                      color={fieldStyles.title.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("title", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("title", { color })
                      }
                    />
                  )}
                </div>

                <div className="field-block">
                  <label className="field-label" htmlFor="date-input">
                    日期
                  </label>
                  <div className="field-control">
                    <input
                      id="date-input"
                      className="text-input date-input"
                      type="date"
                      value={project.content.date}
                      onChange={(event) =>
                        updateContent("date", event.target.value)
                      }
                      data-testid="date-input"
                    />
                    <TextStyleButton
                      id="date"
                      label="日期"
                      fontId={fieldStyles.date.fontId}
                      color={fieldStyles.date.color}
                      open={styleEditor === "date"}
                      onToggle={() => toggleStyleEditor("date")}
                    />
                  </div>
                  {styleEditor === "date" && (
                    <TextStylePanel
                      id="date"
                      label="日期"
                      fontId={fieldStyles.date.fontId}
                      color={fieldStyles.date.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("date", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("date", { color })
                      }
                    />
                  )}
                </div>

                <div className="field-block">
                  <label className="field-label" htmlFor="time-input">
                    时间
                  </label>
                  <div className="field-control">
                    <input
                      id="time-input"
                      className="text-input"
                      type="time"
                      value={project.content.time}
                      onChange={(event) =>
                        updateContent("time", event.target.value)
                      }
                      data-testid="time-input"
                    />
                    <TextStyleButton
                      id="time"
                      label="时间"
                      fontId={fieldStyles.time.fontId}
                      color={fieldStyles.time.color}
                      open={styleEditor === "time"}
                      onToggle={() => toggleStyleEditor("time")}
                    />
                  </div>
                  {styleEditor === "time" && (
                    <TextStylePanel
                      id="time"
                      label="时间"
                      fontId={fieldStyles.time.fontId}
                      color={fieldStyles.time.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("time", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("time", { color })
                      }
                    />
                  )}
                </div>

                <div className="field-block">
                  <label className="field-label" htmlFor="location-input">
                    地点
                  </label>
                  <div className="field-control">
                    <span className="input-with-icon">
                      <MapPin size={15} aria-hidden="true" />
                      <input
                        id="location-input"
                        className="text-input has-icon"
                        value={project.content.location}
                        onChange={(event) =>
                          updateContent("location", event.target.value)
                        }
                        maxLength={36}
                        placeholder="填写地点"
                        data-testid="location-input"
                      />
                    </span>
                    <TextStyleButton
                      id="location"
                      label="地点"
                      fontId={fieldStyles.location.fontId}
                      color={fieldStyles.location.color}
                      open={styleEditor === "location"}
                      onToggle={() => toggleStyleEditor("location")}
                    />
                  </div>
                  {styleEditor === "location" && (
                    <TextStylePanel
                      id="location"
                      label="地点"
                      fontId={fieldStyles.location.fontId}
                      color={fieldStyles.location.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("location", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("location", { color })
                      }
                    />
                  )}
                </div>

                <div className="field-block">
                  <label className="field-label" htmlFor="weather-input">
                    天气 / 补充
                  </label>
                  <div className="field-control">
                    <span className="input-with-icon">
                      <CloudSun size={15} aria-hidden="true" />
                      <input
                        id="weather-input"
                        className="text-input has-icon"
                        value={project.content.weather}
                        onChange={(event) =>
                          updateContent("weather", event.target.value)
                        }
                        maxLength={24}
                        placeholder="例如 晴 24°C"
                        data-testid="weather-input"
                      />
                    </span>
                    <TextStyleButton
                      id="weather"
                      label="天气补充"
                      fontId={fieldStyles.weather.fontId}
                      color={fieldStyles.weather.color}
                      open={styleEditor === "weather"}
                      onToggle={() => toggleStyleEditor("weather")}
                    />
                  </div>
                  {styleEditor === "weather" && (
                    <TextStylePanel
                      id="weather"
                      label="天气补充"
                      fontId={fieldStyles.weather.fontId}
                      color={fieldStyles.weather.color}
                      onFontChange={(fontId) =>
                        updateFieldStyle("weather", { fontId })
                      }
                      onColorChange={(color) =>
                        updateFieldStyle("weather", { color })
                      }
                    />
                  )}
                </div>

                <div className="custom-fields-block">
                  <div className="custom-fields-heading">
                    <span className="field-label">自定义文字</span>
                    <button
                      type="button"
                      className="inline-command"
                      onClick={addCustomField}
                      disabled={project.content.customFields.length >= 6}
                      title="添加自定义文字"
                      data-testid="custom-add"
                    >
                      <Plus size={13} aria-hidden="true" />
                      添加
                    </button>
                  </div>

                  {project.content.customFields.length === 0 ? (
                    <button
                      type="button"
                      className="custom-empty-button"
                      onClick={addCustomField}
                    >
                      <Plus size={15} aria-hidden="true" />
                      添加一条自定义信息
                    </button>
                  ) : (
                    <div className="custom-field-list">
                      {project.content.customFields.map((field, index) => {
                        const labelStyleId = "custom-label-" + index;
                        const valueStyleId = "custom-value-" + index;
                        const labelTitle = "自定义名称 " + (index + 1);
                        const valueTitle = "自定义内容 " + (index + 1);
                        return (
                          <div className="custom-field-item" key={field.id}>
                            <div className="custom-field-row">
                              <input
                                className="text-input custom-label-input"
                                value={field.label}
                                onChange={(event) =>
                                  updateCustomField(field.id, {
                                    label: event.target.value,
                                  })
                                }
                                maxLength={12}
                                placeholder="名称"
                                aria-label={"自定义文字名称 " + (index + 1)}
                                data-testid={"custom-label-" + index}
                              />
                              <TextStyleButton
                                id={labelStyleId}
                                label={labelTitle}
                                fontId={field.labelFontId}
                                color={field.labelColor}
                                open={styleEditor === labelStyleId}
                                onToggle={() => toggleStyleEditor(labelStyleId)}
                              />
                              <button
                                type="button"
                                className="icon-button custom-remove-button"
                                onClick={() => removeCustomField(field.id)}
                                title="删除这条自定义文字"
                                aria-label={"删除自定义文字 " + (index + 1)}
                                data-testid={"custom-remove-" + index}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                            <div className="custom-field-row">
                              <input
                                className="text-input custom-value-input"
                                value={field.value}
                                onChange={(event) =>
                                  updateCustomField(field.id, {
                                    value: event.target.value,
                                  })
                                }
                                maxLength={32}
                                placeholder="填写内容"
                                aria-label={"自定义文字内容 " + (index + 1)}
                                data-testid={"custom-value-" + index}
                              />
                              <TextStyleButton
                                id={valueStyleId}
                                label={valueTitle}
                                fontId={field.fontId}
                                color={field.color}
                                open={styleEditor === valueStyleId}
                                onToggle={() => toggleStyleEditor(valueStyleId)}
                              />
                            </div>
                            {styleEditor === labelStyleId && (
                              <TextStylePanel
                                id={labelStyleId}
                                label={labelTitle}
                                fontId={field.labelFontId}
                                color={field.labelColor}
                                onFontChange={(fontId) =>
                                  updateCustomField(field.id, {
                                    labelFontId: fontId,
                                  })
                                }
                                onColorChange={(labelColor) =>
                                  updateCustomField(field.id, {
                                    labelColor,
                                  })
                                }
                              />
                            )}
                            {styleEditor === valueStyleId && (
                              <TextStylePanel
                                id={valueStyleId}
                                label={valueTitle}
                                fontId={field.fontId}
                                color={field.color}
                                onFontChange={(fontId) =>
                                  updateCustomField(field.id, { fontId })
                                }
                                onColorChange={(color) =>
                                  updateCustomField(field.id, { color })
                                }
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </aside>

        <PreviewStage
          image={image}
          imageLoading={imageLoading || importing}
          templateId={project.templateId}
          content={project.content}
          style={project.style}
          signature={project.signature}
          verification={project.verification}
          draggingFile={draggingFile}
          onChooseImage={() => fileInputRef.current?.click()}
          onPositionChange={(position) => updateStyle({ position })}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        />

        <aside className="side-panel right-panel" aria-label="外观与导出设置">
          <div className="panel-scroll">
            <section className="panel-section">
              <div className="section-heading">
                <div className="section-title">
                  <SlidersHorizontal size={17} aria-hidden="true" />
                  <h2>外观</h2>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={resetStyle}
                  title="恢复默认样式"
                  aria-label="恢复默认样式"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="range-stack">
                <RangeControl
                  label="水印大小"
                  value={project.style.scale}
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  display={Math.round(project.style.scale * 100) + "%"}
                  onChange={(value) => updateStyle({ scale: value })}
                />
                <RangeControl
                  label="不透明度"
                  value={project.style.opacity}
                  min={0.45}
                  max={1}
                  step={0.01}
                  display={Math.round(project.style.opacity * 100) + "%"}
                  onChange={(value) => updateStyle({ opacity: value })}
                />
              </div>

              <div className="control-group">
                <div className="control-heading">
                  <span className="control-label">
                    <Palette size={14} aria-hidden="true" />
                    强调色
                  </span>
                  <code>{project.style.accent.toUpperCase()}</code>
                </div>
                <div className="swatch-row">
                  {ACCENT_SWATCHES.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={
                        "swatch" +
                        (project.style.accent.toUpperCase() === color.toUpperCase()
                          ? " is-selected"
                          : "")
                      }
                      style={{ backgroundColor: color }}
                      onClick={() => updateStyle({ accent: color })}
                      title={"使用强调色 " + color}
                      aria-label={"使用强调色 " + color}
                    />
                  ))}
                  <label className="swatch swatch-custom" title="自定义强调色">
                    <input
                      type="color"
                      value={project.style.accent}
                      onChange={(event) => updateStyle({ accent: event.target.value })}
                      aria-label="自定义强调色"
                    />
                    <span>+</span>
                  </label>
                </div>
              </div>

              <div className="control-group">
                <div className="control-heading">
                  <span className="control-label">
                    <Palette size={14} aria-hidden="true" />
                    底板颜色
                  </span>
                  <code>{project.style.panelColor.toUpperCase()}</code>
                </div>
                <div className="swatch-row">
                  {PANEL_SWATCHES.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={
                        "swatch" +
                        (project.style.panelColor.toUpperCase() ===
                        color.toUpperCase()
                          ? " is-selected"
                          : "")
                      }
                      style={{ backgroundColor: color }}
                      onClick={() => updateStyle({ panelColor: color })}
                      title={"使用底板颜色 " + color}
                      aria-label={"使用底板颜色 " + color}
                    />
                  ))}
                  <label className="swatch swatch-custom" title="自定义底板颜色">
                    <input
                      type="color"
                      value={project.style.panelColor}
                      onChange={(event) =>
                        updateStyle({ panelColor: event.target.value })
                      }
                      aria-label="自定义底板颜色"
                      data-testid="panel-color-input"
                    />
                    <span>+</span>
                  </label>
                </div>
              </div>

              {isCustomFree && (
                <div className="control-group">
                  <span className="control-label">底板样式</span>
                  <div className="segmented-control three-up">
                    {(
                      [
                        ["glass", "玻璃"],
                        ["paper", "纸签"],
                        ["none", "无底"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={
                          project.style.freeBackdrop === value ? "is-active" : ""
                        }
                        onClick={() => updateStyle({ freeBackdrop: value })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {textureAvailable && (
                <div className="toggle-row compact-toggle">
                  <div className="toggle-copy">
                    <strong>纸质纹理</strong>
                    <small>细微纤维与颗粒</small>
                  </div>
                  <button
                    type="button"
                    className={
                      "toggle-switch" +
                      (project.style.paperTexture ? " is-on" : "")
                    }
                    role="switch"
                    aria-checked={project.style.paperTexture}
                    aria-label="纸质纹理"
                    onClick={() =>
                      updateStyle({ paperTexture: !project.style.paperTexture })
                    }
                  >
                    <span />
                  </button>
                </div>
              )}
            </section>

            <section className="panel-section">
              <div className="section-heading">
                <div className="section-title">
                  <Move size={17} aria-hidden="true" />
                  <h2>位置</h2>
                </div>
                <button
                  type="button"
                  className="text-command"
                  onClick={() => updateStyle({ position: null })}
                  disabled={!project.style.position}
                >
                  模板默认
                </button>
              </div>
              <div className="position-status">
                <span
                  className={
                    "position-indicator" +
                    (project.style.position ? " is-custom" : "")
                  }
                  aria-hidden="true"
                >
                  <i />
                </span>
                <div>
                  <strong>
                    {project.style.position ? "自定义位置" : effectiveCorner}
                  </strong>
                  <small>{currentTemplate.name}</small>
                </div>
              </div>
            </section>

            <section className="panel-section module-section">
              <div className="section-heading">
                <div className="section-title">
                  <Fingerprint size={17} aria-hidden="true" />
                  <h2>右下角模块</h2>
                </div>
                <span className="section-count">可独立开关</span>
              </div>

              <div className="module-card">
                <div className="toggle-row">
                  <div className="toggle-copy">
                    <strong>水印相机角标</strong>
                    <small>主文字与下方标签</small>
                  </div>
                  <button
                    type="button"
                    className={
                      "toggle-switch" + (project.signature.enabled ? " is-on" : "")
                    }
                    role="switch"
                    aria-checked={project.signature.enabled}
                    aria-label="显示水印相机角标"
                    onClick={() =>
                      updateSignature({ enabled: !project.signature.enabled })
                    }
                    data-testid="signature-toggle"
                  >
                    <span />
                  </button>
                </div>
                {project.signature.enabled && (
                  <div className="module-inputs">
                    <div className="module-field">
                      <label htmlFor="signature-label-input">主文字 / 字体</label>
                      <div className="module-field-controls">
                        <input
                          id="signature-label-input"
                          className="text-input"
                          value={project.signature.label}
                          onChange={(event) =>
                            updateSignature({ label: event.target.value })
                          }
                          maxLength={8}
                          data-testid="signature-label"
                        />
                        <select
                          className="select-input system-font-select"
                          value={project.signature.labelFont}
                          onChange={(event) =>
                            updateSignature({ labelFont: event.target.value })
                          }
                          title={project.signature.labelFont}
                          aria-label="水印相机字体"
                          data-testid="signature-label-font"
                        >
                          {signatureFontChoices.map((font) => (
                            <option key={font} value={font}>
                              {font}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="module-field">
                      <label htmlFor="signature-tag-input">角标文字 / 字体</label>
                      <div className="module-field-controls">
                        <input
                          id="signature-tag-input"
                          className="text-input"
                          value={project.signature.tag}
                          onChange={(event) =>
                            updateSignature({ tag: event.target.value })
                          }
                          maxLength={6}
                          data-testid="signature-tag"
                        />
                        <select
                          className="select-input system-font-select"
                          value={project.signature.tagFont}
                          onChange={(event) =>
                            updateSignature({ tagFont: event.target.value })
                          }
                          title={project.signature.tagFont}
                          aria-label="真实时间字体"
                          data-testid="signature-tag-font"
                        >
                          {signatureFontChoices.map((font) => (
                            <option key={font} value={font}>
                              {font}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="system-font-status" data-testid="system-font-status">
                      {fontsFromSystem
                        ? "已读取本机 " + systemFonts.length + " 款系统字体"
                        : "常用备用字体 · " + systemFonts.length + " 款"}
                    </div>
                  </div>
                )}
              </div>

              <div className="module-card">
                <div className="toggle-row">
                  <div className="toggle-copy">
                    <strong>防伪信息</strong>
                    <small>随机防伪码</small>
                  </div>
                  <button
                    type="button"
                    className={
                      "toggle-switch" +
                      (project.verification.enabled ? " is-on" : "")
                    }
                    role="switch"
                    aria-checked={project.verification.enabled}
                    aria-label="显示防伪信息"
                    onClick={() =>
                      updateVerification({
                        enabled: !project.verification.enabled,
                      })
                    }
                    data-testid="verification-toggle"
                  >
                    <span />
                  </button>
                </div>
                {project.verification.enabled && (
                  <div className="verification-box">
                    <div className="verification-code">
                      <span>防伪</span>
                      <strong data-testid="verification-code">
                        {project.verification.code}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="text-command regenerate-command"
                      onClick={regenerateCode}
                      data-testid="verification-regenerate"
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      重新生成
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section className="panel-section export-section">
              <div className="section-heading">
                <div className="section-title">
                  <Download size={17} aria-hidden="true" />
                  <h2>导出设置</h2>
                </div>
                {image && (
                  <span className="section-count">
                    {image.width} × {image.height}
                  </span>
                )}
              </div>

              <div className="control-group">
                <span className="control-label">图片格式</span>
                <div className="segmented-control">
                  {(
                    [
                      ["jpeg", "JPG"],
                      ["png", "PNG"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={project.format === value ? "is-active" : ""}
                      onClick={() =>
                        setProject((previous) => ({
                          ...previous,
                          format: value as ExportFormat,
                        }))
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {project.format === "jpeg" && (
                <div className="range-stack compact-ranges">
                  <RangeControl
                    label="导出质量"
                    value={project.quality}
                    min={60}
                    max={100}
                    step={1}
                    display={project.quality + "%"}
                    onChange={(value) =>
                      setProject((previous) => ({
                        ...previous,
                        quality: value,
                      }))
                    }
                  />
                </div>
              )}

              <label className="field-block export-name-field">
                <span className="field-label">导出文件名</span>
                <span className="filename-input">
                  <ImageIcon size={15} aria-hidden="true" />
                  <input
                    className="text-input has-icon"
                    value={project.outputName}
                    onChange={(event) =>
                      setProject((previous) => ({
                        ...previous,
                        outputName: event.target.value,
                      }))
                    }
                    maxLength={70}
                    aria-label="导出文件名"
                    data-testid="filename-input"
                  />
                  <b>{exportSuffix}</b>
                </span>
              </label>

              <button
                type="button"
                className="button button-export-wide"
                onClick={() => void handleExport()}
                disabled={!image || exporting}
                title="导出图片（Ctrl+E）"
              >
                <Download size={17} aria-hidden="true" />
                按原图尺寸导出
              </button>
              <div className="export-footnote">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>原图不会被修改，水印作为独立图层合成</span>
              </div>
            </section>
          </div>
        </aside>
      </div>

      {toast && (
        <div
          className={"toast toast-" + toast.kind}
          role={toast.kind === "error" ? "alert" : "status"}
          data-testid="toast"
        >
          {toast.kind === "success" ? (
            <CheckCircle2 size={18} aria-hidden="true" />
          ) : (
            <AlertCircle size={18} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
