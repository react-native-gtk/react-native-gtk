//! Copies the pixels of a buffer a client shares with the compositor (`wl_shm`)
//! out of its shared memory. This is the one place the automation tool reads memory
//! no safe API can give it: the client may write to it at any time, so it is
//! copied once, row by row, into memory of the automation tool's own.

#![allow(unsafe_code)]

use smithay::reexports::wayland_server::protocol::{wl_buffer::WlBuffer, wl_shm};
use smithay::wayland::shm::with_buffer_contents;

/// A buffer's pixels: 32-bit words, `0xAARRGGBB`, row after row.
pub struct Pixels {
    pub width: usize,
    pub height: usize,
    /// Whether the buffer's alpha means anything: ARGB8888 rather than
    /// XRGB8888.
    pub has_alpha: bool,
    pub words: Vec<u32>,
}

/// Copies an SHM buffer's pixels, if it is ARGB8888 or XRGB8888, the formats
/// GTK and Mesa's software Vulkan driver use.
///
/// # Errors
///
/// Why it can't: the buffer isn't SHM, its format is another, or it lies
/// outside its pool.
pub fn copy(buffer: &WlBuffer) -> Result<Pixels, String> {
    with_buffer_contents(buffer, |pool, pool_length, data| {
        let has_alpha = match data.format {
            wl_shm::Format::Argb8888 => true,
            wl_shm::Format::Xrgb8888 => false,
            format => {
                return Err(format!(
                    "a buffer's format is {format:?}, not ARGB8888 or XRGB8888"
                ));
            }
        };
        let (Ok(offset), Ok(width), Ok(height), Ok(stride)) = (
            usize::try_from(data.offset),
            usize::try_from(data.width),
            usize::try_from(data.height),
            usize::try_from(data.stride),
        ) else {
            return Err("a buffer has a negative size or offset".to_owned());
        };
        let row_length = width * 4;
        let end = height.checked_sub(1).map_or(Some(offset), |last_row| {
            offset
                .checked_add(last_row.checked_mul(stride)?)?
                .checked_add(row_length)
        });
        if stride < row_length || end.is_none_or(|end| end > pool_length) {
            return Err("a buffer lies outside its pool".to_owned());
        }
        let mut bytes = vec![0_u8; row_length * height];
        for (row, destination) in bytes.chunks_exact_mut(row_length).enumerate() {
            // SAFETY: the row lies inside the pool, which `with_buffer_contents`
            // keeps mapped while this runs, as checked above. The client may
            // write to it meanwhile; the bytes are copied as they are, and a
            // client that does gets a torn screenshot, never the automation tool's
            // memory.
            unsafe {
                std::ptr::copy_nonoverlapping(
                    pool.add(offset + row * stride),
                    destination.as_mut_ptr(),
                    row_length,
                );
            }
        }
        // wl_shm's formats are little-endian words.
        let words = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|word| u32::from_le_bytes(*word))
            .collect();
        Ok(Pixels {
            width,
            height,
            has_alpha,
            words,
        })
    })
    .map_err(|error| format!("a buffer could not be read: {error}"))?
}
