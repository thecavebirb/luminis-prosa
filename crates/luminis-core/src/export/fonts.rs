use base64::Engine;
use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point, Transform};
use krilla::num::NormalizedF32;
use krilla::paint::{Fill, Stroke};
use krilla::surface::Surface;
use krilla::text::{Font, TextDirection};
use ttf_parser::Face;

pub static COURIER_REGULAR: &[u8] =
    include_bytes!("../../../../assets/fonts/CourierPrime-Regular.ttf");
pub static COURIER_BOLD: &[u8] =
    include_bytes!("../../../../assets/fonts/CourierPrime-Bold.ttf");
pub static COURIER_ITALIC: &[u8] =
    include_bytes!("../../../../assets/fonts/CourierPrime-Italic.ttf");
pub static COURIER_BOLD_ITALIC: &[u8] =
    include_bytes!("../../../../assets/fonts/CourierPrime-BoldItalic.ttf");

pub static SERIF_REGULAR: &[u8] =
    include_bytes!("../../../../assets/fonts/GentiumBookPlus-Regular.ttf");
pub static SERIF_BOLD: &[u8] =
    include_bytes!("../../../../assets/fonts/GentiumBookPlus-Bold.ttf");
pub static SERIF_ITALIC: &[u8] =
    include_bytes!("../../../../assets/fonts/GentiumBookPlus-Italic.ttf");
pub static SERIF_BOLD_ITALIC: &[u8] =
    include_bytes!("../../../../assets/fonts/GentiumBookPlus-BoldItalic.ttf");

#[derive(Clone, Copy)]
pub enum FontFamily {
    Courier,
    Serif,
}

pub fn font_bytes(family: FontFamily, bold: bool, italic: bool) -> &'static [u8] {
    match (family, bold, italic) {
        (FontFamily::Courier, false, false) => COURIER_REGULAR,
        (FontFamily::Courier, true, false) => COURIER_BOLD,
        (FontFamily::Courier, false, true) => COURIER_ITALIC,
        (FontFamily::Courier, true, true) => COURIER_BOLD_ITALIC,
        (FontFamily::Serif, false, false) => SERIF_REGULAR,
        (FontFamily::Serif, true, false) => SERIF_BOLD,
        (FontFamily::Serif, false, true) => SERIF_ITALIC,
        (FontFamily::Serif, true, true) => SERIF_BOLD_ITALIC,
    }
}

pub struct FontSet {
    pub courier_regular: Font,
    pub courier_bold: Font,
    pub courier_italic: Font,
    pub courier_bold_italic: Font,
    pub serif_regular: Font,
    pub serif_bold: Font,
    pub serif_italic: Font,
    pub serif_bold_italic: Font,
}

impl FontSet {
    pub fn load() -> Result<Self, String> {
        Ok(Self {
            courier_regular: load_krilla_font(COURIER_REGULAR, "CourierPrime-Regular")?,
            courier_bold: load_krilla_font(COURIER_BOLD, "CourierPrime-Bold")?,
            courier_italic: load_krilla_font(COURIER_ITALIC, "CourierPrime-Italic")?,
            courier_bold_italic: load_krilla_font(COURIER_BOLD_ITALIC, "CourierPrime-BoldItalic")?,
            serif_regular: load_krilla_font(SERIF_REGULAR, "GentiumBookPlus-Regular")?,
            serif_bold: load_krilla_font(SERIF_BOLD, "GentiumBookPlus-Bold")?,
            serif_italic: load_krilla_font(SERIF_ITALIC, "GentiumBookPlus-Italic")?,
            serif_bold_italic: load_krilla_font(SERIF_BOLD_ITALIC, "GentiumBookPlus-BoldItalic")?,
        })
    }

    pub fn pick(&self, family: FontFamily, bold: bool, italic: bool) -> Font {
        match (family, bold, italic) {
            (FontFamily::Courier, false, false) => self.courier_regular.clone(),
            (FontFamily::Courier, true, false) => self.courier_bold.clone(),
            (FontFamily::Courier, false, true) => self.courier_italic.clone(),
            (FontFamily::Courier, true, true) => self.courier_bold_italic.clone(),
            (FontFamily::Serif, false, false) => self.serif_regular.clone(),
            (FontFamily::Serif, true, false) => self.serif_bold.clone(),
            (FontFamily::Serif, false, true) => self.serif_italic.clone(),
            (FontFamily::Serif, true, true) => self.serif_bold_italic.clone(),
        }
    }
}

fn load_krilla_font(bytes: &'static [u8], label: &str) -> Result<Font, String> {
    Font::new(bytes.into(), 0).ok_or_else(|| format!("Failed to load font: {label}"))
}

/// Measures text width in PDF points using real TTF glyph advance widths.
pub fn measure_text_pt(
    family: FontFamily,
    bold: bool,
    italic: bool,
    font_size_pt: f32,
    text: &str,
) -> f32 {
    let bytes = font_bytes(family, bold, italic);
    let Ok(face) = Face::parse(bytes, 0) else {
        return text.chars().count() as f32 * font_size_pt * 0.55;
    };
    let upem = face.units_per_em() as f32;
    let scale = font_size_pt / upem;
    let mut width_units: u32 = 0;
    let space_adv = face
        .glyph_index(' ')
        .and_then(|gid| face.glyph_hor_advance(gid))
        .unwrap_or((upem * 0.5) as u16);

    for ch in text.chars() {
        let adv = face
            .glyph_index(ch)
            .and_then(|gid| face.glyph_hor_advance(gid))
            .unwrap_or(space_adv);
        width_units += adv as u32;
    }
    width_units as f32 * scale
}

pub fn draw_hline(
    surface: &mut Surface,
    x1: f32,
    y: f32,
    x2: f32,
    width: f32,
    color: Option<rgb::Color>,
) {
    let mut pb = PathBuilder::new();
    pb.move_to(x1, y);
    pb.line_to(x2, y);
    if let Some(path) = pb.finish() {
        let mut stroke = Stroke {
            width,
            ..Default::default()
        };
        if let Some(c) = color {
            stroke.paint = c.into();
        }
        surface.set_stroke(Some(stroke));
        surface.draw_path(&path);
        surface.set_stroke(None);
    }
}

pub fn draw_colored_text(
    surface: &mut Surface,
    font: Font,
    size: f32,
    x: f32,
    y: f32,
    text: &str,
    color: rgb::Color,
) {
    if text.is_empty() {
        return;
    }
    surface.set_fill(Some(Fill {
        paint: color.into(),
        opacity: NormalizedF32::ONE,
        rule: Default::default(),
    }));
    surface.draw_text(
        Point::from_xy(x, y),
        font,
        size,
        text,
        false,
        TextDirection::LeftToRight,
    );
    surface.set_fill(None);
}

pub fn draw_watermark(
    surface: &mut Surface,
    font: Font,
    family: FontFamily,
    watermark: Option<&str>,
    page_w: f32,
    page_h: f32,
) {
    let Some(raw) = watermark else { return };
    let text = raw.trim();
    if text.is_empty() {
        return;
    }
    let font_size = (page_w * 0.085).clamp(28.0, 54.0);
    let text_w = measure_text_pt(family, true, false, font_size, text);
    let cx = page_w * 0.5;
    let cy = page_h * 0.5;

    surface.push_transform(&Transform::from_rotate_at(-38.0, cx, cy));
    surface.set_fill(Some(Fill {
        paint: rgb::Color::new(105, 105, 105).into(),
        opacity: NormalizedF32::new(0.14).unwrap(),
        rule: Default::default(),
    }));
    surface.draw_text(
        Point::from_xy(cx - text_w * 0.5, cy + font_size * 0.35),
        font,
        font_size,
        text,
        false,
        TextDirection::LeftToRight,
    );
    surface.set_fill(None);
    surface.pop();
}

pub fn parse_hex_color(hex_str: &str, default: rgb::Color) -> rgb::Color {
    let clean = hex_str.trim().trim_start_matches('#');
    if clean.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&clean[0..2], 16),
            u8::from_str_radix(&clean[2..4], 16),
            u8::from_str_radix(&clean[4..6], 16),
        ) {
            return rgb::Color::new(r, g, b);
        }
    }
    default
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum CoverImageKind {
    Png,
    Jpeg,
    Webp,
}

pub fn load_cover_image(spec: &str) -> Option<(Vec<u8>, CoverImageKind)> {
    let trimmed = spec.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(rest) = trimmed.strip_prefix("data:") {
        let (header, b64) = rest.split_once(";base64,")?;
        let kind = if header.contains("png") {
            CoverImageKind::Png
        } else if header.contains("jpeg") || header.contains("jpg") {
            CoverImageKind::Jpeg
        } else if header.contains("webp") {
            CoverImageKind::Webp
        } else {
            return None;
        };
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(b64.trim())
            .ok()?;
        return Some((bytes, kind));
    }

    let bytes = std::fs::read(trimmed).ok()?;
    let lower = trimmed.to_ascii_lowercase();
    let kind = if lower.ends_with(".png") {
        CoverImageKind::Png
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        CoverImageKind::Jpeg
    } else if lower.ends_with(".webp") {
        CoverImageKind::Webp
    } else if bytes.starts_with(b"\x89PNG") {
        CoverImageKind::Png
    } else if bytes.starts_with(b"\xFF\xD8") {
        CoverImageKind::Jpeg
    } else {
        return None;
    };
    Some((bytes, kind))
}
