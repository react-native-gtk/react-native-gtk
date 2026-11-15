#pragma once

// The GTK platform's text layout, built on Pango. It replaces ReactCommon's
// placeholder in platform/cxx, which measures every text as empty; the build
// puts this directory on the include path in its place.

#include <react/renderer/attributedstring/AttributedStringBox.h>
#include <react/renderer/attributedstring/ParagraphAttributes.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/textlayoutmanager/TextLayoutContext.h>
#include <react/renderer/textlayoutmanager/TextMeasureCache.h>
#include <react/utils/ContextContainer.h>

#include <cairo.h>
#include <pango/pango.h>

#include <memory>
#include <string>
#include <vector>

namespace facebook::react {

// Context container key for the font family of text that sets none, as a
// std::string. The host sets it to GTK's interface font.
inline constexpr char DefaultFontFamilyKey[] = "RNGtkDefaultFontFamily";

// How text renders, as GTK renders a widget's: its font options (hinting,
// antialiasing) and whether glyph positions are rounded to whole pixels.
struct FontRendering {
  std::shared_ptr<const cairo_font_options_t> options;
  bool roundGlyphPositions = false;
};

// Context container key for the font rendering of every text, as a
// FontRendering. The host sets it to its window's, which GTK's settings
// decide.
inline constexpr char FontRenderingKey[] = "RNGtkFontRendering";

struct PangoLayoutDeleter {
  void operator()(PangoLayout* layout) const noexcept {
    g_object_unref(layout);
  }
};
using PangoLayoutPtr = std::unique_ptr<PangoLayout, PangoLayoutDeleter>;

class TextLayoutManager {
 public:
  explicit TextLayoutManager(
      const std::shared_ptr<const ContextContainer>& contextContainer);
  virtual ~TextLayoutManager() = default;

  TextLayoutManager(const TextLayoutManager&) = delete;
  TextLayoutManager& operator=(const TextLayoutManager&) = delete;
  TextLayoutManager(TextLayoutManager&&) = delete;
  TextLayoutManager& operator=(TextLayoutManager&&) = delete;

  virtual TextMeasurement measure(
      const AttributedStringBox& attributedStringBox,
      const ParagraphAttributes& paragraphAttributes,
      const TextLayoutContext& layoutContext,
      const LayoutConstraints& layoutConstraints) const;

  // Line metrics, for baseline alignment and onTextLayout.
  LinesMeasurements measureLines(
      const AttributedStringBox& attributedStringBox,
      const ParagraphAttributes& paragraphAttributes,
      const Size& size) const;

  // Lays out text the way it is measured, wrapping at `width`. Measuring and
  // drawing share this, so text is drawn exactly where it was laid out. Can be
  // called from any thread.
  PangoLayoutPtr createLayout(
      const AttributedString& attributedString,
      const ParagraphAttributes& paragraphAttributes,
      Float width) const;

  // The event emitter of the text fragment drawn at `point` of `layout`, which
  // createLayout made from `attributedString`, in the layout's coordinates,
  // as iOS's RCTTextLayoutManager finds it: a nested Text's, for a press on
  // it. Null where there is no text, and on inline views, which are views of
  // their own.
  SharedEventEmitter getEventEmitterAtPoint(
      PangoLayout* layout,
      const AttributedString& attributedString,
      Point point) const;

  // Where each of `attributedString`'s fragments ends in the text of a layout
  // createLayout makes from it, in bytes, in the fragments' order.
  std::vector<size_t> fragmentEnds(
      const AttributedString& attributedString) const;

  // Styles text as `textAttributes` say, whatever its length. Editable text
  // uses it, so it looks like measured text. Returns a new reference.
  PangoAttrList* createTextAttributes(
      const TextAttributes& textAttributes) const;

 protected:
  std::shared_ptr<const ContextContainer> contextContainer_;
  TextMeasureCache textMeasureCache_;
  LineMeasureCache lineMeasureCache_;
  std::string defaultFontFamily_;
  FontRendering fontRendering_;
};

} // namespace facebook::react
