//! Saves screenshots as PNG: RGBA, with straight alpha, which PNG has, from
//! the premultiplied pixels the compositor composites, rounded as the
//! driver's Weston module rounded them.

use std::fs::File;
use std::io::{self, BufWriter};
use std::path::Path;

use crate::compositor::Image;

/// Writes `image` to the PNG `path`.
///
/// # Errors
///
/// If the file can't be written.
pub fn save(image: &Image, path: &Path) -> io::Result<()> {
    let mut rgba = Vec::with_capacity(image.pixels.len() * 4);
    for &pixel in &image.pixels {
        let alpha = pixel >> 24;
        for shift in [16, 8, 0] {
            let value = (pixel >> shift) & 0xff;
            let straight = (value * 255 + alpha / 2).checked_div(alpha).unwrap_or(0);
            rgba.push(u8::try_from(straight.min(0xff)).expect("clamped to a byte"));
        }
        rgba.push(u8::try_from(alpha).expect("a byte"));
    }
    let (Ok(width), Ok(height)) = (u32::try_from(image.width), u32::try_from(image.height)) else {
        return Err(io::Error::other("the image is too large for a PNG"));
    };
    let mut encoder = png::Encoder::new(BufWriter::new(File::create(path)?), width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().map_err(io::Error::other)?;
    writer.write_image_data(&rgba).map_err(io::Error::other)?;
    writer.finish().map_err(io::Error::other)
}
