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
#include <react/utils/hash_combine.h>

#include <cairo.h>
#include <pango/pango.h>

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace facebook::react {

// How text renders, as GTK renders a widget's: its font options (hinting,
// antialiasing) and whether glyph positions are rounded to whole pixels.
struct FontRendering {
  std::shared_ptr<const cairo_font_options_t> options;
  bool roundGlyphPositions = false;

  bool operator==(const FontRendering& other) const;
};

// The fonts text takes from the desktop: the family of text that sets no
// fontFamily, GTK's interface font, and how GTK renders text. Each change,
// of these or of the installed fonts, has another revision.
struct TextFonts {
  std::string defaultFamily{"Sans"};
  FontRendering rendering;
  uint64_t revision{0};
};

// What gives text its fonts, as they change while the app runs. The host
// provides it in the context container, under TextFontsKey, as a
// std::shared_ptr<const TextFontsSource>. Any thread.
class TextFontsSource {
 public:
  virtual ~TextFontsSource() = default;
  virtual std::shared_ptr<const TextFonts> textFonts() const = 0;
};

inline constexpr char TextFontsKey[] = "RNGtkTextFonts";

// A key of upstream's text caches, for the fonts of `revision`: once the
// fonts change, what was measured with the last ages out of the cache.
template <typename KeyT>
struct FontsCacheKey {
  KeyT key;
  uint64_t revision;

  bool operator==(const FontsCacheKey& other) const = default;
};

struct PangoLayoutDeleter {
  void operator()(PangoLayout* layout) const noexcept {
    g_object_unref(layout);
  }
};
using PangoLayoutPtr = std::unique_ptr<PangoLayout, PangoLayoutDeleter>;

} // namespace facebook::react

template <typename KeyT>
struct std::hash<facebook::react::FontsCacheKey<KeyT>> {
  size_t operator()(const facebook::react::FontsCacheKey<KeyT>& key) const {
    return facebook::react::hash_combine(key.key, key.revision);
  }
};

namespace facebook::react {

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
  // The fonts now, or the defaults without a source.
  std::shared_ptr<const TextFonts> fonts() const;

  std::shared_ptr<const ContextContainer> contextContainer_;
  std::shared_ptr<const TextFontsSource> fontsSource_;
  SimpleThreadSafeCache<
      FontsCacheKey<TextMeasureCacheKey>,
      TextMeasurement,
      kSimpleThreadSafeCacheSizeCap>
      textMeasureCache_;
  SimpleThreadSafeCache<
      FontsCacheKey<LineMeasureCacheKey>,
      LinesMeasurements,
      kSimpleThreadSafeCacheSizeCap>
      lineMeasureCache_;
};

} // namespace facebook::react
