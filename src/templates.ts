import type {
  FieldTextStyles,
  FontId,
  TemplateId,
  WatermarkFieldKey,
} from "./types";

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  shortName: string;
  description: string;
  defaultAccent: string;
  defaultPanelColor: string;
  defaultFieldStyles: FieldTextStyles;
  defaultCorner: "左下角" | "左上角" | "右下角";
}

export interface FontOption {
  id: FontId;
  name: string;
  note: string;
  stack: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: "modern",
    name: "现代黑体",
    note: "清晰、通用",
    stack:
      '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif',
  },
  {
    id: "deng",
    name: "清朗等线",
    note: "轻盈、紧凑",
    stack: '"DengXian", "等线", "Microsoft YaHei UI", sans-serif',
  },
  {
    id: "hei",
    name: "稳重黑体",
    note: "醒目、饱满",
    stack: '"SimHei", "黑体", "Microsoft YaHei", sans-serif',
  },
  {
    id: "serif",
    name: "书刊宋体",
    note: "纸签、明信片",
    stack: '"STZhongsong", "Songti SC", "SimSun", "宋体", serif',
  },
  {
    id: "kai",
    name: "手写楷体",
    note: "人文、旅行",
    stack: '"KaiTi", "STKaiti", "楷体", "SimSun", serif',
  },
  {
    id: "display",
    name: "窄体数字",
    note: "时间、数据强调",
    stack:
      '"Bahnschrift", "DIN Alternate", "Arial Narrow", "Microsoft YaHei UI", sans-serif',
  },
];

export const FIELD_STYLE_KEYS: WatermarkFieldKey[] = [
  "eyebrow",
  "title",
  "date",
  "time",
  "location",
  "weather",
  "custom",
];

function templateFieldStyles(
  baseFont: FontId,
  fonts: Partial<Record<WatermarkFieldKey, FontId>>,
  colors: Record<WatermarkFieldKey, string>,
): FieldTextStyles {
  return FIELD_STYLE_KEYS.reduce((result, key) => {
    result[key] = { fontId: fonts[key] ?? baseFont, color: colors[key] };
    return result;
  }, {} as FieldTextStyles);
}

export function cloneFieldStyles(styles: FieldTextStyles): FieldTextStyles {
  return FIELD_STYLE_KEYS.reduce((result, key) => {
    result[key] = { ...styles[key] };
    return result;
  }, {} as FieldTextStyles);
}

export const TEMPLATES: TemplateMeta[] = [
  {
    id: "field",
    name: "现场记录",
    shortName: "记录",
    description: "深色圆角信息卡，适合工作和现场记录",
    defaultAccent: "#FFB547",
    defaultPanelColor: "#111923",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
      },
      {
        eyebrow: "#FFB547",
        title: "#FFFFFF",
        date: "#E1E8EF",
        time: "#FFFFFF",
        location: "#DCE5ED",
        weather: "#CBD8E4",
        custom: "#E7EEF5",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "work",
    name: "工作记录",
    shortName: "工作",
    description: "彩色标题栏与浅色内容区，适合日常工作留档",
    defaultAccent: "#3FAE58",
    defaultPanelColor: "#F4F6F5",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
      },
      {
        eyebrow: "#EAF8EF",
        title: "#FFFFFF",
        date: "#27362F",
        time: "#27362F",
        location: "#26332D",
        weather: "#52675B",
        custom: "#344A3E",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "project",
    name: "工程记录",
    shortName: "工程",
    description: "工程标题、高亮内容和多行施工信息",
    defaultAccent: "#2864E8",
    defaultPanelColor: "#F7F8FA",
    defaultFieldStyles: templateFieldStyles(
      "hei",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "modern",
        custom: "hei",
      },
      {
        eyebrow: "#E8F0FF",
        title: "#FFFFFF",
        date: "#24313D",
        time: "#24313D",
        location: "#26303A",
        weather: "#52606D",
        custom: "#172027",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "duty",
    name: "执勤巡逻",
    shortName: "执勤",
    description: "蓝底黄框、箭头分隔带与红色地点标记，还原真实水印相机执勤巡逻布局",
    defaultAccent: "#FDEF58",
    defaultPanelColor: "#4658D0",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "modern",
        title: "modern",
        date: "display",
        time: "display",
        location: "modern",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#172027",
        title: "#FFFFFF",
        date: "#FFFFFF",
        time: "#FFFFFF",
        location: "#FFFFFF",
        weather: "#E4E9FF",
        custom: "#EDF1FF",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "attendance",
    name: "考勤打卡",
    shortName: "打卡",
    description: "打卡标签、大号时间和多行位置记录",
    defaultAccent: "#20C7A1",
    defaultPanelColor: "#142027",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "modern",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#172027",
        title: "#FFFFFF",
        date: "#D8E6EC",
        time: "#F5FCFF",
        location: "#E8F2F6",
        weather: "#C5D8E1",
        custom: "#E2EEF3",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "onsite",
    name: "现场拍照",
    shortName: "现场",
    description: "大号半透明场景字，叠加时间与地点",
    defaultAccent: "#FFFFFF",
    defaultPanelColor: "#D4D7DA",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#FFFFFF",
        title: "#D8DFE4",
        date: "#FFFFFF",
        time: "#FFFFFF",
        location: "#F0F4F7",
        weather: "#E8EEF2",
        custom: "#F2F6F8",
      },
    ),
    defaultCorner: "左上角",
  },
  {
    id: "digital",
    name: "秒表水印",
    shortName: "秒表",
    description: "深色电子面板与大号时间读数",
    defaultAccent: "#FFD43B",
    defaultPanelColor: "#0E151B",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#FFD43B",
        title: "#FFFFFF",
        date: "#AFC0CC",
        time: "#F7FBFF",
        location: "#E7EFF5",
        weather: "#C8D7E1",
        custom: "#E1EBF1",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "bigtime",
    name: "大时刻",
    shortName: "大时刻",
    description: "超大时间与对比色冒号，适合照片主体",
    defaultAccent: "#FFD54A",
    defaultPanelColor: "#111923",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#FFD54A",
        title: "#FFFFFF",
        date: "#F1F4F7",
        time: "#FFFFFF",
        location: "#DCE5EC",
        weather: "#CBD8E2",
        custom: "#E5EDF4",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "timecode",
    name: "时间刻度",
    shortName: "刻度",
    description: "横向时间条，信息集中、清晰",
    defaultAccent: "#35D0BA",
    defaultPanelColor: "#0B1117",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "modern",
        custom: "modern",
      },
      {
        eyebrow: "#35D0BA",
        title: "#FFFFFF",
        date: "#E6ECF2",
        time: "#FFFFFF",
        location: "#D4E0E8",
        weather: "#B8CCD8",
        custom: "#E1EAF0",
      },
    ),
    defaultCorner: "左上角",
  },
  {
    id: "custommark",
    name: "自定义水印",
    shortName: "自定义",
    description: "强调色侧边栏与多行自定义文字",
    defaultAccent: "#F5C14C",
    defaultPanelColor: "#151D24",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "serif",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
        custom: "modern",
      },
      {
        eyebrow: "#F5C14C",
        title: "#FFFFFF",
        date: "#E7ECF0",
        time: "#FFFFFF",
        location: "#D2DDE5",
        weather: "#BFD0DA",
        custom: "#E1EAF1",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "city",
    name: "城市漫游",
    shortName: "漫游",
    description: "大号日期与留白，适合旅行和街拍",
    defaultAccent: "#FF7A59",
    defaultPanelColor: "#FFFFFF",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "serif",
        date: "display",
        time: "display",
        location: "kai",
        weather: "deng",
        custom: "kai",
      },
      {
        eyebrow: "#FF8A6D",
        title: "#FFFFFF",
        date: "#FFFFFF",
        time: "#FFFFFF",
        location: "#F3F5F7",
        weather: "#E4EBF0",
        custom: "#EFF3F6",
      },
    ),
    defaultCorner: "左下角",
  },
  {
    id: "postcard",
    name: "旅行明信片",
    shortName: "明信片",
    description: "带纸质纹理的圆角卡片，适合风景照片",
    defaultAccent: "#E85D3F",
    defaultPanelColor: "#F8F5EE",
    defaultFieldStyles: templateFieldStyles(
      "serif",
      {
        eyebrow: "display",
        title: "serif",
        date: "display",
        time: "display",
        location: "kai",
        weather: "serif",
        custom: "serif",
      },
      {
        eyebrow: "#8A5B3D",
        title: "#2A2622",
        date: "#3B332D",
        time: "#8A4F35",
        location: "#5F554B",
        weather: "#84644D",
        custom: "#4E443A",
      },
    ),
    defaultCorner: "右下角",
  },
  {
    id: "free",
    name: "自由卡",
    shortName: "自由",
    description: "可切换底板、颜色、字体的通用样式",
    defaultAccent: "#FFB547",
    defaultPanelColor: "#111923",
    defaultFieldStyles: templateFieldStyles(
      "modern",
      {
        eyebrow: "display",
        title: "hei",
        date: "display",
        time: "display",
        location: "deng",
        weather: "deng",
      },
      {
        eyebrow: "#FFB547",
        title: "#FFFFFF",
        date: "#E1E8EF",
        time: "#FFFFFF",
        location: "#DCE5ED",
        weather: "#CBD8E4",
        custom: "#E7EEF5",
      },
    ),
    defaultCorner: "左下角",
  },
];

export const ACCENT_SWATCHES = [
  "#FFB547",
  "#FFD54A",
  "#FF7A59",
  "#35D0BA",
  "#49A8FF",
  "#FF5F8F",
  "#F2F2F2",
];

export const PANEL_SWATCHES = [
  "#111923",
  "#1D2A32",
  "#2864E8",
  "#4658D0",
  "#3FAE58",
  "#F4F6F5",
  "#F8F5EE",
  "#6A4C93",
];

export const TEXT_SWATCHES = [
  "#FFFFFF",
  "#E2E8F0",
  "#94A3B8",
  "#172027",
  "#FFB547",
  "#FFD54A",
  "#FF7A59",
  "#35D0BA",
  "#49A8FF",
  "#FF5F8F",
];

export function templateMeta(id: TemplateId): TemplateMeta {
  return TEMPLATES.find((item) => item.id === id) ?? TEMPLATES[0];
}

export function fontOption(id: FontId): FontOption {
  return FONT_OPTIONS.find((item) => item.id === id) ?? FONT_OPTIONS[0];
}

export function fontStack(id: FontId): string {
  return fontOption(id).stack;
}
