use std::{fs, path::Path};

/// Nur ein Dateiname, nie ein Pfad: Die Datei landet immer im Download-Ordner.
fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\', ':']).next().unwrap_or("");
    let base = base.trim_start_matches('.').trim();
    if base.is_empty() { "export.csv".into() } else { base.into() }
}

/// Überschreibt nichts: "audit.csv", "audit (2).csv", …
pub fn write_new(dir: &Path, name: &str, content: &str) -> Result<String, String> {
    let name = safe_name(name);
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (name.clone(), String::new()),
    };
    for n in 1..1000 {
        let file = if n == 1 { name.clone() } else { format!("{stem} ({n}){ext}") };
        let path = dir.join(&file);
        match fs::OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut f) => {
                use std::io::Write;
                f.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
                return Ok(path.to_string_lossy().into_owned());
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("Zu viele Dateien mit diesem Namen".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn name_never_leaves_the_folder() {
        assert_eq!(safe_name("../../.ssh/config"), "config");
        assert_eq!(safe_name("/etc/.hosts"), "hosts");
        assert_eq!(safe_name(".."), "export.csv");
        assert_eq!(safe_name("audit 2026.csv"), "audit 2026.csv");
    }

    #[test]
    fn second_export_keeps_the_first() {
        let dir = std::env::temp_dir().join(format!("c360-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        write_new(&dir, "audit.csv", "a").unwrap();
        let second = write_new(&dir, "audit.csv", "b").unwrap();
        assert!(second.ends_with("audit (2).csv"));
        assert_eq!(fs::read_to_string(dir.join("audit.csv")).unwrap(), "a");
        fs::remove_dir_all(dir).unwrap();
    }
}
