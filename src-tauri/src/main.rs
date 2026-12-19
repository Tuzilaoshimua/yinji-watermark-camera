#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::collections::BTreeMap;

#[cfg(target_os = "windows")]
use winreg::{
    enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE},
    RegKey,
};

#[cfg(target_os = "windows")]
const WINDOWS_FONT_KEY: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts";

fn clean_font_family(raw: &str) -> Vec<String> {
    let trimmed = raw.trim();
    let without_type = trimmed
        .strip_suffix(')')
        .and_then(|value| value.rfind(" (").map(|index| &value[..index]))
        .unwrap_or(trimmed);

    without_type
        .split('&')
        .filter_map(|part| {
            let mut name = part.trim();
            if name.is_empty() || name.starts_with('@') {
                return None;
            }
            for suffix in [
                " bold italic",
                " bold",
                " italic",
                " oblique",
                " light italic",
                " light",
                " semibold",
                " semi bold",
                " regular",
                " medium",
                " thin",
            ] {
                let lower = name.to_ascii_lowercase();
                if let Some(prefix) = lower.strip_suffix(suffix) {
                    name = &name[..prefix.len()];
                    break;
                }
            }
            let name = name.trim();
            (!name.is_empty()).then(|| name.to_string())
        })
        .collect()
}

fn parse_font_names(values: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut unique = BTreeMap::<String, String>::new();
    for raw in values {
        for family in clean_font_family(&raw) {
            unique
                .entry(family.to_ascii_lowercase())
                .or_insert(family);
        }
    }
    let mut fonts: Vec<String> = unique.into_values().collect();
    fonts.sort_by(|left, right| left.to_ascii_lowercase().cmp(&right.to_ascii_lowercase()));
    fonts
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn list_system_fonts() -> Result<Vec<String>, String> {
    let mut values = Vec::new();
    for hive in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
        if let Ok(key) = RegKey::predef(hive).open_subkey(WINDOWS_FONT_KEY) {
            for entry in key.enum_values().filter_map(Result::ok) {
                values.push(entry.0);
            }
        }
    }
    if values.is_empty() {
        return Err("未从 Windows 字体注册表读取到字体".to_string());
    }
    Ok(parse_font_names(values))
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn list_system_fonts() -> Result<Vec<String>, String> {
    Ok(Vec::new())
}

#[tauri::command]
async fn save_export(
    suggested_name: String,
    data_base64: String,
) -> Result<Option<String>, String> {
    let bytes = STANDARD
        .decode(data_base64.as_bytes())
        .map_err(|error| format!("导出数据无法解析：{error}"))?;

    let is_png = suggested_name.to_ascii_lowercase().ends_with(".png");
    let mut dialog = rfd::AsyncFileDialog::new()
        .set_title("导出水印图片")
        .set_file_name(&suggested_name);
    dialog = if is_png {
        dialog.add_filter("PNG 图片", &["png"])
    } else {
        dialog.add_filter("JPEG 图片", &["jpg", "jpeg"])
    };

    let Some(file) = dialog.save_file().await else {
        return Ok(None);
    };

    let path = file.path().to_path_buf();
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("无法创建导出目录：{error}"))?;
        }
    }
    std::fs::write(&path, &bytes).map_err(|error| format!("写入导出图片失败：{error}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_export, list_system_fonts])
        .run(tauri::generate_context!())
        .expect("运行合成专用 · 水印相机失败");
}

#[cfg(test)]
mod tests {
    use super::parse_font_names;

    #[test]
    fn parses_and_deduplicates_windows_font_names() {
        let fonts = parse_font_names(vec![
            "Arial Bold (TrueType)".to_string(),
            "Arial (TrueType)".to_string(),
            "Microsoft YaHei & Microsoft YaHei UI (TrueType)".to_string(),
            "@SimSun (TrueType)".to_string(),
            "DengXian Regular (TrueType)".to_string(),
        ]);
        assert_eq!(
            fonts,
            vec!["Arial", "DengXian", "Microsoft YaHei", "Microsoft YaHei UI"]
        );
    }
}
