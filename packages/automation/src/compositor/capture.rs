//! Screenshots, and recordings' frames: what the compositor shows,
//! composited from the buffers its clients gave it, as a desktop takes a
//! window's screenshot, onto a transparent image. A window's is its window
//! geometry, with its dialogs, menus and tooltips over it, but not the app's
//! other windows, and without its shadow; the screen's is the whole output,
//! every window on it.
//!
//! Buffers composite 1:1, a buffer pixel to a screen pixel, as GTK gives them
//! at the output's scale, so a screenshot has that many pixels for each
//! logical one: a surface whose buffer would be resampled, cropped or turned
//! is refused. Compositing is pixman's OVER, to the bit, so
//! screenshots match those Weston's pixman renderer gave.

use smithay::backend::renderer::utils::RendererSurfaceStateUserData;
use smithay::desktop::{PopupManager, Window};
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;
use smithay::utils::{Logical, Physical, Point, Rectangle, Size, Transform};
use smithay::wayland::compositor::{TraversalAction, with_surface_tree_downward};
use smithay::wayland::shell::xdg::ToplevelSurface;
use smithay::wayland::single_pixel_buffer::get_single_pixel_buffer;

use super::{Compositor, shm};

/// What a screenshot shows.
#[derive(Debug, Clone, Copy)]
pub enum Area<'a> {
    /// A window, with its dialogs, menus and tooltips.
    Window(&'a Window),
    /// The whole output.
    Screen,
}

/// Why a screenshot couldn't be taken.
#[derive(Debug)]
pub enum CaptureError {
    /// The window doesn't show.
    NoWindow,
    /// A surface shows in a way screenshots don't composite.
    Unsupported(String),
}

/// An image: premultiplied `0xAARRGGBB` pixels, row after row.
pub struct Image {
    pub width: usize,
    pub height: usize,
    pub pixels: Vec<u32>,
}

/// Takes a screenshot of `area`.
///
/// # Errors
///
/// If the window doesn't show, or a surface's buffer would be resampled,
/// cropped or turned.
pub fn capture(compositor: &Compositor, area: Area) -> Result<Image, CaptureError> {
    let region = region(compositor, area)?;
    composite(compositor, area, region, Vec::new())
}

/// Takes a screenshot of `area` with its top left corner where it is, and
/// `size` whatever its own, as a recording's frames keep theirs: cut where
/// the area is larger, and transparent where it is smaller. Composites onto
/// `pixels`, an earlier image's, rather than new memory.
///
/// # Errors
///
/// As `capture`.
pub fn capture_sized(
    compositor: &Compositor,
    area: Area,
    size: Size<i32, Logical>,
    pixels: Vec<u32>,
) -> Result<Image, CaptureError> {
    let region = Rectangle::new(region(compositor, area)?.loc, size);
    composite(compositor, area, region, pixels)
}

/// Where `area` is on the screen.
fn region(compositor: &Compositor, area: Area) -> Result<Rectangle<i32, Logical>, CaptureError> {
    match area {
        Area::Window(window) => compositor
            .space
            .element_geometry(window)
            .ok_or(CaptureError::NoWindow),
        Area::Screen => Ok(compositor.output_geometry()),
    }
}

/// Composites what shows in `region` of the screen onto `pixels`: every
/// window, or, for a window's area, the window and its dialogs.
fn composite(
    compositor: &Compositor,
    area: Area,
    region: Rectangle<i32, Logical>,
    pixels: Vec<u32>,
) -> Result<Image, CaptureError> {
    let target = match area {
        Area::Window(window) => window.toplevel(),
        Area::Screen => None,
    };
    let scale = compositor.output.current_scale().integer_scale();
    let mut canvas = Canvas::new(region, scale, pixels);
    for window in compositor.space.elements() {
        let Some(toplevel) = window.toplevel() else {
            continue;
        };
        if target.is_some_and(|target| !is_within(compositor, toplevel, target)) {
            continue;
        }
        let surface = toplevel.wl_surface().clone();
        let Some(location) = compositor.space.element_location(window) else {
            continue;
        };
        draw_tree(&mut canvas, &surface, location - window.geometry().loc)?;
        draw_popups(&mut canvas, &surface, location)?;
    }
    Ok(canvas.into_image())
}

/// Whether `toplevel` is `target`, or a dialog of it, or of one of its
/// dialogs.
fn is_within(
    compositor: &Compositor,
    toplevel: &ToplevelSurface,
    target: &ToplevelSurface,
) -> bool {
    let mut current = Some(toplevel.clone());
    while let Some(toplevel) = current {
        if toplevel == *target {
            return true;
        }
        current = toplevel.parent().and_then(|parent| {
            compositor
                .space
                .elements()
                .filter_map(Window::toplevel)
                .find(|each| *each.wl_surface() == parent)
                .cloned()
        });
    }
    false
}

/// Draws a window's popups over it, each over its parent, with `location`
/// where the window's geometry starts, from which their positioners place
/// them, as they place them from their parents' geometries.
fn draw_popups(
    canvas: &mut Canvas,
    surface: &WlSurface,
    location: Point<i32, Logical>,
) -> Result<(), CaptureError> {
    for (popup, offset) in PopupManager::popups_for_surface(surface) {
        let popup_origin = location + offset - popup.geometry().loc;
        draw_tree(canvas, popup.wl_surface(), popup_origin)?;
    }
    Ok(())
}

/// What a surface of a tree shows, and where its origin is.
struct Layer {
    surface: WlSurface,
    origin: Point<i32, Logical>,
}

/// Draws a surface and its subsurfaces, in their stacking order, with the
/// surface's origin at `origin`.
fn draw_tree(
    canvas: &mut Canvas,
    surface: &WlSurface,
    origin: Point<i32, Logical>,
) -> Result<(), CaptureError> {
    // From the front to the back, as the tree is walked downward.
    let mut layers = Vec::new();
    with_surface_tree_downward(
        surface,
        origin,
        |_, states, location| {
            let view = states
                .data_map
                .get::<RendererSurfaceStateUserData>()
                .and_then(|state| state.lock().ok()?.view());
            match view {
                Some(view) => TraversalAction::DoChildren(*location + view.offset),
                // An unmapped surface hides its subsurfaces.
                None => TraversalAction::SkipChildren,
            }
        },
        |surface, states, location| {
            let has_view = states
                .data_map
                .get::<RendererSurfaceStateUserData>()
                .is_some_and(|state| state.lock().is_ok_and(|state| state.view().is_some()));
            if has_view {
                let offset = states
                    .data_map
                    .get::<RendererSurfaceStateUserData>()
                    .and_then(|state| state.lock().ok()?.view())
                    .map(|view| view.offset)
                    .unwrap_or_default();
                layers.push(Layer {
                    surface: surface.clone(),
                    origin: *location + offset,
                });
            }
        },
        |_, _, _| true,
    );
    for layer in layers.iter().rev() {
        draw_surface(canvas, layer)?;
    }
    Ok(())
}

/// Draws one surface's buffer.
fn draw_surface(canvas: &mut Canvas, layer: &Layer) -> Result<(), CaptureError> {
    smithay::wayland::compositor::with_states(&layer.surface, |states| {
        let Some(state) = states.data_map.get::<RendererSurfaceStateUserData>() else {
            return Ok(());
        };
        let state = state
            .lock()
            .map_err(|_| CaptureError::Unsupported("a surface's state is poisoned".to_owned()))?;
        let (Some(buffer), Some(view)) = (state.buffer(), state.view()) else {
            return Ok(());
        };
        let destination = Rectangle::new(layer.origin, view.dst).to_physical(canvas.scale);
        if let Ok(pixel) = get_single_pixel_buffer(buffer) {
            canvas.fill(destination, single_pixel_color(pixel));
            return Ok(());
        }
        // The whole buffer, unturned, with a pixel for each of the output's
        // where the surface shows: at the buffer's own scale, or at scale 1
        // with a viewport, as GTK draws.
        let buffer_size = state.buffer_size();
        let whole = view.src.loc == Point::from((0.0, 0.0))
            && buffer_size == Some(view.src.size.to_i32_round());
        let one_to_one = buffer_size.map(|size| size.to_physical(state.buffer_scale()))
            == Some(view.dst.to_physical(canvas.scale));
        if state.buffer_transform() != Transform::Normal || !whole || !one_to_one {
            return Err(CaptureError::Unsupported(
                "a surface of the app is cropped, turned, or scaled other than the output"
                    .to_owned(),
            ));
        }
        let pixels = shm::copy(buffer).map_err(CaptureError::Unsupported)?;
        canvas.draw(destination.loc, &pixels);
        Ok(())
    })
}

/// A single-pixel buffer's color, premultiplied, as Weston's pixman renderer
/// had it: each channel a fraction in single precision, then 16 bits, then
/// the top 8.
fn single_pixel_color(
    pixel: &smithay::wayland::single_pixel_buffer::SinglePixelBufferUserData,
) -> u32 {
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let channel = |value: u32| -> u32 {
        let fraction = (f64::from(value) / f64::from(u32::MAX)) as f32;
        u32::from((fraction * 65535.0) as u16 >> 8)
    };
    (channel(pixel.a) << 24) | (channel(pixel.r) << 16) | (channel(pixel.g) << 8) | channel(pixel.b)
}

/// The image a screenshot composites onto, which is `region` of the screen,
/// with `scale` pixels for each of its logical ones.
struct Canvas {
    region: Rectangle<i32, Physical>,
    scale: i32,
    pixels: Vec<u32>,
}

impl Canvas {
    /// A transparent canvas, on `pixels`' memory.
    fn new(region: Rectangle<i32, Logical>, scale: i32, mut pixels: Vec<u32>) -> Self {
        let region = region.to_physical(scale);
        let size = usize::try_from(region.size.w).unwrap_or(0)
            * usize::try_from(region.size.h).unwrap_or(0);
        pixels.clear();
        pixels.resize(size, 0);
        Self {
            region,
            scale,
            pixels,
        }
    }

    /// The part of `rectangle` the canvas has, in the canvas's coordinates.
    fn clip(&self, rectangle: Rectangle<i32, Physical>) -> Option<Rectangle<i32, Physical>> {
        let mut clipped = rectangle.intersection(self.region)?;
        clipped.loc -= self.region.loc;
        Some(clipped)
    }

    fn index(&self, x: i32, y: i32) -> usize {
        let width = usize::try_from(self.region.size.w).unwrap_or(0);
        usize::try_from(y).unwrap_or(0) * width + usize::try_from(x).unwrap_or(0)
    }

    /// Composites a color over a rectangle.
    fn fill(&mut self, rectangle: Rectangle<i32, Physical>, color: u32) {
        let Some(clipped) = self.clip(rectangle) else {
            return;
        };
        let columns = usize::try_from(clipped.size.w).unwrap_or(0);
        for y in clipped.loc.y..clipped.loc.y + clipped.size.h {
            let start = self.index(clipped.loc.x, y);
            for pixel in &mut self.pixels[start..start + columns] {
                *pixel = over(color, *pixel);
            }
        }
    }

    /// Composites a buffer's pixels with their top left corner at `origin`.
    fn draw(&mut self, origin: Point<i32, Physical>, pixels: &shm::Pixels) {
        let (Ok(width), Ok(height)) = (i32::try_from(pixels.width), i32::try_from(pixels.height))
        else {
            return;
        };
        let Some(clipped) = self.clip(Rectangle::new(origin, (width, height).into())) else {
            return;
        };
        let source_origin = clipped.loc + self.region.loc - origin;
        let opaque = if pixels.has_alpha { 0 } else { 0xff00_0000 };
        let columns = usize::try_from(clipped.size.w).unwrap_or(0);
        let source_x = usize::try_from(source_origin.x).unwrap_or(0);
        for y in 0..clipped.size.h {
            let source_y = usize::try_from(source_origin.y + y).unwrap_or(0);
            let source_start = source_y * pixels.width + source_x;
            let sources = &pixels.words[source_start..source_start + columns];
            let start = self.index(clipped.loc.x, clipped.loc.y + y);
            for (pixel, &source) in self.pixels[start..start + columns].iter_mut().zip(sources) {
                *pixel = over(source | opaque, *pixel);
            }
        }
    }

    fn into_image(self) -> Image {
        Image {
            width: usize::try_from(self.region.size.w).unwrap_or(0),
            height: usize::try_from(self.region.size.h).unwrap_or(0),
            pixels: self.pixels,
        }
    }
}

/// `source` OVER `destination`, both premultiplied `0xAARRGGBB`, as pixman
/// computes it: each destination channel times the source's inverse alpha,
/// divided by 255 with pixman's rounding, plus the source's, saturated.
fn over(source: u32, destination: u32) -> u32 {
    let alpha = source >> 24;
    if alpha == 0xff {
        return source;
    }
    let inverse = 0xff - alpha;
    let mut result = 0;
    for shift in [0, 8, 16, 24] {
        let d = (destination >> shift) & 0xff;
        let s = (source >> shift) & 0xff;
        let t = d * inverse + 0x80;
        let scaled = ((t >> 8) + t) >> 8;
        result |= (scaled + s).min(0xff) << shift;
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_opaque_source_replaces_the_destination() {
        assert_eq!(over(0xff12_3456, 0x8000_0000), 0xff12_3456);
    }

    #[test]
    fn a_transparent_source_keeps_the_destination() {
        assert_eq!(over(0x0000_0000, 0xff10_2030), 0xff10_2030);
    }

    #[test]
    fn a_translucent_source_blends_as_pixman_does() {
        // Half-transparent black over opaque white: 255 * 128 / 255, rounded.
        assert_eq!(over(0x7f00_0000, 0xffff_ffff), 0xff80_8080);
    }

    #[test]
    fn single_pixel_colors_take_the_top_bits_as_weston_did() {
        let pixel = |r, g, b, a| smithay::wayland::single_pixel_buffer::SinglePixelBufferUserData {
            r,
            g,
            b,
            a,
        };
        assert_eq!(
            single_pixel_color(&pixel(u32::MAX, 0, 0, u32::MAX)),
            0xffff_0000
        );
        assert_eq!(single_pixel_color(&pixel(0, 0, 0, 0)), 0);
        assert_eq!(
            single_pixel_color(&pixel(0xfafa_fafa, 0xfafa_fafa, 0xfafa_fafa, u32::MAX)),
            0xfffa_fafa
        );
    }
}
