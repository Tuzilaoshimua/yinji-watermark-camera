export type TemplateId =
  | "field"
  | "work"
  | "project"
  | "duty"
  | "attendance"
  | "onsite"
  | "digital"
  | "bigtime"
  | "timecode"
  | "custommark"
  | "city"
  | "postcard"
  | "free";

export type ExportFormat = "jpeg" | "png";
export type FreeBackdrop = "glass" | "paper" | "none";
export type FontId = "modern" | "deng" | "hei" | "serif" | "kai" | "display";
export type WatermarkFieldKey =
  | "eyebrow"
  | "title"
  | "date"
  | "time"
  | "location"
  | "weather"
  | "custom";

export interface FieldTextStyle {
  fontId: FontId;
  color: string;
}

export type FieldTextStyles = Record<WatermarkFieldKey, FieldTextStyle>;

export interface CustomField {
  id: string;
  label: string;
  value: string;
  fontId: FontId;
  color: string;
  labelFontId: FontId;
  labelColor: string;
}

export interface WatermarkContent {
  eyebrow: string;
  title: string;
  date: string;
  time: string;
  location: string;
  weather: string;
  customFields: CustomField[];
}

export interface WatermarkStyle {
  scale: number;
  opacity: number;
  accent: string;
  panelColor: string;
  fieldStyles: FieldTextStyles;
  freeBackdrop: FreeBackdrop;
  paperTexture: boolean;
  position: { x: number; y: number } | null;
}

export interface SignatureStampState {
  enabled: boolean;
  label: string;
  tag: string;
  labelFont: string;
  tagFont: string;
}

export interface VerificationState {
  enabled: boolean;
  code: string;
}

export interface ProjectSettings {
  templateId: TemplateId;
  content: WatermarkContent;
  style: WatermarkStyle;
  signature: SignatureStampState;
  verification: VerificationState;
  format: ExportFormat;
  quality: number;
  outputName: string;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
