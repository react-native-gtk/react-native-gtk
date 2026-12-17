#include "TextLayoutManager.h"

#include <react/renderer/textlayoutmanager/TextMeasurementRounding.h>

#include <hb-ot.h>
#include <pango/pangocairo.h>

#include <algorithm>
#include <cmath>
#include <optional>
#include <vector>

namespace facebook::react {

namespace {

// React Native's default font size.
constexpr Float kDefaultFontSize = 14;

int toPangoUnits(Float value) {
  return static_cast<int>(std::lround(value * PANGO_SCALE));
}

Float fromPangoUnits(int value) {
  return static_cast<Float>(value) / PANGO_SCALE;
}

guint16 toPangoColorComponent(float component) {
  return static_cast<guint16>(std::lround(component * 65535));
}

PangoContext* createPangoContext(const FontRendering& rendering) {
  // Pango's default font map is per thread.
  PangoContext* context =
      pango_font_map_create_context(pango_cairo_font_map_get_default());
  // Lay text out and draw it as GTK does its widgets' text.
  pango_cairo_context_set_font_options(context, rendering.options.get());
  pango_context_set_round_glyph_positions(
      context, rendering.roundGlyphPositions);
  // Each paragraph's direction comes from its text, and none from the
  // context's, so Pango never swaps left and right alignment for a paragraph
  // in another direction: layouts align as the view's direction says.
  pango_context_set_base_dir(context, PANGO_DIRECTION_NEUTRAL);
  return context;
}

// Pango contexts are not thread-safe. Text is measured on React Native's
// threads and drawn on the main thread, so each thread gets its own, with
// the rendering of the first layout made on it, as an app's never changes.
PangoContext* pangoContextForCurrentThread(const FontRendering& rendering) {
  thread_local std::unique_ptr<PangoContext, void (*)(gpointer)> context{
      createPangoContext(rendering), g_object_unref};
  return context.get();
}

// How much the font scale grows the text's sizes, as iOS's
// RCTEffectiveFontSizeMultiplierFromTextAttributes: not at all without
// allowFontScaling, and at most maxFontSizeMultiplier.
Float fontSizeMultiplier(const TextAttributes& attributes) {
  if (!attributes.allowFontScaling.value_or(true)) {
    return 1;
  }
  const Float multiplier = std::isnan(attributes.fontSizeMultiplier)
      ? 1
      : attributes.fontSizeMultiplier;
  const Float maximum = attributes.maxFontSizeMultiplier;
  return !std::isnan(maximum) && maximum >= 1 ? std::min(maximum, multiplier)
                                              : multiplier;
}

PangoFontDescription* createFontDescription(
    const TextAttributes& attributes,
    const std::string& defaultFontFamily) {
  PangoFontDescription* description = pango_font_description_new();

  const auto& family = attributes.fontFamily;
  pango_font_description_set_family(
      description,
      family.empty() || family == "System" ? defaultFontFamily.c_str()
                                           : family.c_str());

  const Float size = (std::isnan(attributes.fontSize) ? kDefaultFontSize
                                                      : attributes.fontSize) *
      fontSizeMultiplier(attributes);
  // Absolute sizes are in pixels, React Native's unit, whatever the
  // display's resolution.
  pango_font_description_set_absolute_size(description, size * PANGO_SCALE);

  if (attributes.fontWeight) {
    // Both use the CSS weight scale.
    pango_font_description_set_weight(
        description, static_cast<PangoWeight>(*attributes.fontWeight));
  }
  if (attributes.fontStyle == FontStyle::Italic) {
    pango_font_description_set_style(description, PANGO_STYLE_ITALIC);
  } else if (attributes.fontStyle == FontStyle::Oblique) {
    pango_font_description_set_style(description, PANGO_STYLE_OBLIQUE);
  }
  return description;
}

void insertAttribute(
    PangoAttrList* list,
    PangoAttribute* attribute,
    size_t start,
    size_t end) {
  attribute->start_index = static_cast<guint>(start);
  attribute->end_index = static_cast<guint>(end);
  pango_attr_list_insert(list, attribute);
}

void insertColorAttributes(
    PangoAttrList* list,
    const SharedColor& color,
    PangoAttribute* (*colorAttribute)(guint16, guint16, guint16),
    PangoAttribute* (*alphaAttribute)(guint16),
    Float opacity,
    size_t start,
    size_t end) {
  auto components = colorComponentsFromColor(color);
  // A span's opacity, as iOS applies it: to its colors.
  if (!std::isnan(opacity)) {
    components.alpha *= opacity;
  }
  insertAttribute(
      list,
      colorAttribute(
          toPangoColorComponent(components.red),
          toPangoColorComponent(components.green),
          toPangoColorComponent(components.blue)),
      start,
      end);
  // Opaque too, or it would take the alpha of the color the layout is drawn
  // with, the theme's, which is translucent in libadwaita's light style.
  // Pango's alpha 0 means none set, which GTK draws at the theme color's
  // alpha: transparent is the least alpha Pango has, which draws nothing.
  insertAttribute(
      list,
      alphaAttribute(
          std::max<guint16>(toPangoColorComponent(components.alpha), 1)),
      start,
      end);
}

// The OpenType features of a fontVariant, as Android's TextAttributeProps
// names them, in CSS's font-feature-settings syntax, which Pango takes.
std::string fontFeatures(FontVariant variant) {
  const auto bits = static_cast<int>(variant);
  std::string features;
  auto add = [&](FontVariant flag, const char* feature) {
    if ((bits & static_cast<int>(flag)) != 0) {
      features += (features.empty() ? "" : ", ") + std::string(feature);
    }
  };
  add(FontVariant::SmallCaps, "smcp");
  add(FontVariant::OldstyleNums, "onum");
  add(FontVariant::LiningNums, "lnum");
  add(FontVariant::TabularNums, "tnum");
  add(FontVariant::ProportionalNums, "pnum");
  // stylistic-one to stylistic-twenty, the bits after ProportionalNums.
  for (int set = 1; set <= 20; ++set) {
    const auto flag = static_cast<FontVariant>(
        static_cast<int>(FontVariant::StylisticOne) << (set - 1));
    char feature[5];
    g_snprintf(feature, sizeof(feature), "ss%02d", set);
    add(flag, feature);
  }
  return features;
}

void insertTextAttributes(
    PangoAttrList* list,
    const TextAttributes& attributes,
    const std::string& defaultFontFamily,
    size_t start,
    size_t end) {
  g_autoptr(PangoFontDescription) fontDescription =
      createFontDescription(attributes, defaultFontFamily);
  insertAttribute(list, pango_attr_font_desc_new(fontDescription), start, end);

  // React Native's C++ gives text without a color black
  // (TextAttributes::defaultTextAttributes); Text's and TextInput's JavaScript
  // give it the theme's first (Text.gtk.js, TextInput.gtk.js).
  insertColorAttributes(
      list,
      attributes.foregroundColor
          ? attributes.foregroundColor
          : SharedColor{hostPlatformColorFromRGBA(0, 0, 0, 255)},
      pango_attr_foreground_new,
      pango_attr_foreground_alpha_new,
      attributes.opacity,
      start,
      end);
  if (attributes.backgroundColor) {
    insertColorAttributes(
        list,
        attributes.backgroundColor,
        pango_attr_background_new,
        pango_attr_background_alpha_new,
        attributes.opacity,
        start,
        end);
  }

  if (!std::isnan(attributes.letterSpacing)) {
    insertAttribute(
        list,
        pango_attr_letter_spacing_new(toPangoUnits(attributes.letterSpacing)),
        start,
        end);
  }
  if (!std::isnan(attributes.lineHeight)) {
    insertAttribute(
        list,
        pango_attr_line_height_new_absolute(toPangoUnits(
            attributes.lineHeight * fontSizeMultiplier(attributes))),
        start,
        end);
  }
  if (attributes.fontVariant) {
    const std::string features = fontFeatures(*attributes.fontVariant);
    if (!features.empty()) {
      insertAttribute(
          list, pango_attr_font_features_new(features.c_str()), start, end);
    }
  }

  const auto decoration =
      attributes.textDecorationLineType.value_or(TextDecorationLineType::None);
  const bool underline = decoration == TextDecorationLineType::Underline ||
      decoration == TextDecorationLineType::UnderlineStrikethrough;
  const bool strikethrough =
      decoration == TextDecorationLineType::Strikethrough ||
      decoration == TextDecorationLineType::UnderlineStrikethrough;
  if (underline) {
    PangoUnderline style = PANGO_UNDERLINE_SINGLE;
    switch (
        attributes.textDecorationStyle.value_or(TextDecorationStyle::Solid)) {
      case TextDecorationStyle::Double:
        style = PANGO_UNDERLINE_DOUBLE;
        break;
      case TextDecorationStyle::Wavy:
        style = PANGO_UNDERLINE_ERROR;
        break;
      default:
        break;
    }
    insertAttribute(list, pango_attr_underline_new(style), start, end);
  }
  if (strikethrough) {
    insertAttribute(list, pango_attr_strikethrough_new(TRUE), start, end);
  }
  if ((underline || strikethrough) && attributes.textDecorationColor) {
    const auto components =
        colorComponentsFromColor(attributes.textDecorationColor);
    const auto red = toPangoColorComponent(components.red);
    const auto green = toPangoColorComponent(components.green);
    const auto blue = toPangoColorComponent(components.blue);
    if (underline) {
      insertAttribute(
          list, pango_attr_underline_color_new(red, green, blue), start, end);
    }
    if (strikethrough) {
      insertAttribute(
          list,
          pango_attr_strikethrough_color_new(red, green, blue),
          start,
          end);
    }
  }
}

std::string transformText(
    const std::string& text,
    std::optional<TextTransform> transform) {
  auto transformWith = [&](gchar* (*function)(const gchar*, gssize)) {
    g_autofree gchar* transformed =
        function(text.data(), static_cast<gssize>(text.size()));
    return std::string{transformed};
  };

  switch (transform.value_or(TextTransform::None)) {
    case TextTransform::Uppercase:
      return transformWith(g_utf8_strup);
    case TextTransform::Lowercase:
      return transformWith(g_utf8_strdown);
    case TextTransform::Capitalize: {
      std::string result;
      bool atWordStart = true;
      for (const gchar* p = text.data(); p < text.data() + text.size();
           p = g_utf8_next_char(p)) {
        gunichar character = g_utf8_get_char(p);
        if (atWordStart) {
          character = g_unichar_totitle(character);
        }
        atWordStart = !g_unichar_isalnum(character);
        gchar buffer[6];
        result.append(buffer, g_unichar_to_utf8(character, buffer));
      }
      return result;
    }
    default:
      return text;
  }
}

// Where lines go, whatever the text's own direction, as iOS's
// RCTResolveTextAlignment and Android's text gravity place them: the natural
// alignment, start and end follow the view's direction, and left and right
// swap while it lays out right to left.
PangoAlignment toPangoAlignment(TextAlignment alignment, bool isRTL) {
  switch (alignment) {
    case TextAlignment::Center:
      return PANGO_ALIGN_CENTER;
    case TextAlignment::Right:
    case TextAlignment::End:
      return isRTL ? PANGO_ALIGN_LEFT : PANGO_ALIGN_RIGHT;
    default:
      return isRTL ? PANGO_ALIGN_RIGHT : PANGO_ALIGN_LEFT;
  }
}

PangoEllipsizeMode toPangoEllipsizeMode(EllipsizeMode mode) {
  switch (mode) {
    case EllipsizeMode::Head:
      return PANGO_ELLIPSIZE_START;
    case EllipsizeMode::Middle:
      return PANGO_ELLIPSIZE_MIDDLE;
    case EllipsizeMode::Tail:
      return PANGO_ELLIPSIZE_END;
    case EllipsizeMode::Clip:
      return PANGO_ELLIPSIZE_NONE;
  }
  return PANGO_ELLIPSIZE_END;
}

// The number of lines drawn: all of them, unless numberOfLines cuts the
// text without an ellipsis, which Pango cannot do itself.
int visibleLineCount(
    PangoLayout* layout,
    const ParagraphAttributes& paragraphAttributes) {
  const int lineCount = pango_layout_get_line_count(layout);
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode == EllipsizeMode::Clip) {
    return std::min(lineCount, paragraphAttributes.maximumNumberOfLines);
  }
  return lineCount;
}

Size measureLayout(
    PangoLayout* layout,
    const ParagraphAttributes& paragraphAttributes) {
  const int lineCount = visibleLineCount(layout, paragraphAttributes);
  if (lineCount == pango_layout_get_line_count(layout)) {
    PangoRectangle logical;
    pango_layout_get_extents(layout, nullptr, &logical);
    return Size{
        .width = fromPangoUnits(logical.width),
        .height = fromPangoUnits(logical.height)};
  }

  int width = 0;
  int bottom = 0;
  g_autoptr(PangoLayoutIter) iter = pango_layout_get_iter(layout);
  for (int line = 0; line < lineCount; ++line) {
    PangoRectangle logical;
    pango_layout_iter_get_line_extents(iter, nullptr, &logical);
    width = std::max(width, logical.width);
    bottom = logical.y + logical.height;
    pango_layout_iter_next_line(iter);
  }
  return Size{.width = fromPangoUnits(width), .height = fromPangoUnits(bottom)};
}

// The text is drawn at its measured width. Pango can need a little more than
// a layout's extents to break its lines the same way at that width, for
// example the letter spacing after a line's last character. Widens `size`,
// one device pixel at a time, until it does.
void widenToKeepLineBreaks(
    PangoLayout* layout,
    Size& size,
    Float pointScaleFactor) {
  constexpr int kMaxAttempts = 8;
  const int lineCount = pango_layout_get_line_count(layout);
  const bool ellipsized = pango_layout_is_ellipsized(layout);
  const int width = pango_layout_get_width(layout);
  for (int attempt = 0; attempt < kMaxAttempts; ++attempt) {
    pango_layout_set_width(layout, toPangoUnits(size.width));
    if (pango_layout_get_line_count(layout) == lineCount &&
        static_cast<bool>(pango_layout_is_ellipsized(layout)) == ellipsized) {
      break;
    }
    size.width += 1 / pointScaleFactor;
  }
  pango_layout_set_width(layout, width);
}

// An inline view inside text, which reserves its size on the line.
struct InlineView {
  int index;
  Size size;
};

// Where each inline view goes, in the order the views appear: sitting on the
// baseline of its line.
TextMeasurement::Attachments measureAttachments(
    PangoLayout* layout,
    const std::vector<InlineView>& inlineViews) {
  TextMeasurement::Attachments attachments;
  if (inlineViews.empty()) {
    return attachments;
  }
  g_autoptr(PangoLayoutIter) iter = pango_layout_get_iter(layout);
  auto next = inlineViews.begin();
  do {
    if (pango_layout_iter_get_index(iter) != next->index) {
      continue;
    }
    PangoRectangle logical;
    pango_layout_iter_get_char_extents(iter, &logical);
    const Float baseline = fromPangoUnits(pango_layout_iter_get_baseline(iter));
    attachments.push_back(
        TextMeasurement::Attachment{
            .frame =
                {.origin =
                     {.x = fromPangoUnits(logical.x),
                      .y = baseline - next->size.height},
                 .size = next->size},
            .isClipped = false});
    ++next;
  } while (next != inlineViews.end() && pango_layout_iter_next_char(iter));
  return attachments;
}

Float fontMetric(PangoFont* font, hb_ot_metrics_tag_t tag) {
  hb_position_t position = 0;
  hb_ot_metrics_get_position_with_fallback(
      pango_font_get_hb_font(font), tag, &position);
  // Pango scales its HarfBuzz fonts to Pango units.
  return fromPangoUnits(position);
}

// A fragment's text in a layout: an inline view's placeholder, or the
// fragment's string as its textTransform says.
std::string layoutText(const AttributedString::Fragment& fragment) {
  return fragment.isAttachment()
      ? fragment.string
      : transformText(fragment.string, fragment.textAttributes.textTransform);
}

PangoLayoutPtr buildLayout(
    const AttributedString& attributedString,
    const ParagraphAttributes& paragraphAttributes,
    Float width,
    const std::string& defaultFontFamily,
    const FontRendering& fontRendering,
    std::vector<InlineView>* inlineViews) {
  PangoLayoutPtr layout{
      pango_layout_new(pangoContextForCurrentThread(fontRendering))};
  g_autoptr(PangoAttrList) attributes = pango_attr_list_new();
  std::string text;
  std::optional<TextAlignment> alignment =
      attributedString.getBaseTextAttributes().alignment;
  std::optional<LayoutDirection> layoutDirection =
      attributedString.getBaseTextAttributes().layoutDirection;

  for (const auto& fragment : attributedString.getFragments()) {
    const size_t start = text.size();
    text += layoutText(fragment);
    if (fragment.isAttachment()) {
      // Reserves the inline view's size on the baseline.
      const auto& size = fragment.parentShadowView.layoutMetrics.frame.size;
      PangoRectangle rectangle{
          .x = 0,
          .y = -toPangoUnits(size.height),
          .width = toPangoUnits(size.width),
          .height = toPangoUnits(size.height)};
      insertAttribute(
          attributes,
          pango_attr_shape_new(&rectangle, &rectangle),
          start,
          text.size());
      if (inlineViews != nullptr) {
        inlineViews->push_back(
            {.index = static_cast<int>(start), .size = size});
      }
      continue;
    }
    insertTextAttributes(
        attributes,
        fragment.textAttributes,
        defaultFontFamily,
        start,
        text.size());
    if (!alignment) {
      alignment = fragment.textAttributes.alignment;
    }
    if (!layoutDirection) {
      layoutDirection = fragment.textAttributes.layoutDirection;
    }
  }

  // Sets the height of empty text and of empty lines.
  g_autoptr(PangoFontDescription) baseFont = createFontDescription(
      attributedString.getBaseTextAttributes(), defaultFontFamily);
  pango_layout_set_font_description(layout.get(), baseFont);

  pango_layout_set_text(
      layout.get(), text.data(), static_cast<int>(text.size()));
  pango_layout_set_attributes(layout.get(), attributes);

  const auto textAlignment = alignment.value_or(TextAlignment::Natural);
  pango_layout_set_alignment(
      layout.get(),
      toPangoAlignment(
          textAlignment, layoutDirection == LayoutDirection::RightToLeft));
  pango_layout_set_justify(
      layout.get(), textAlignment == TextAlignment::Justified);

  pango_layout_set_wrap(layout.get(), PANGO_WRAP_WORD_CHAR);
  if (std::isfinite(width) && width > 0) {
    pango_layout_set_width(layout.get(), toPangoUnits(width));
  }
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode != EllipsizeMode::Clip) {
    pango_layout_set_ellipsize(
        layout.get(), toPangoEllipsizeMode(paragraphAttributes.ellipsizeMode));
    // A negative height is a number of lines.
    pango_layout_set_height(
        layout.get(), -paragraphAttributes.maximumNumberOfLines);
  }
  return layout;
}

} // namespace

bool FontRendering::operator==(const FontRendering& other) const {
  if (roundGlyphPositions != other.roundGlyphPositions) {
    return false;
  }
  if (options == nullptr || other.options == nullptr) {
    return options == other.options;
  }
  return cairo_font_options_equal(options.get(), other.options.get()) != 0;
}

TextLayoutManager::TextLayoutManager(
    const std::shared_ptr<const ContextContainer>& contextContainer)
    : contextContainer_(contextContainer),
      fontsSource_(
          contextContainer
              ->find<std::shared_ptr<const TextFontsSource>>(TextFontsKey)
              .value_or(nullptr)),
      textMeasureCache_(kSimpleThreadSafeCacheSizeCap),
      lineMeasureCache_(kSimpleThreadSafeCacheSizeCap) {}

std::shared_ptr<const TextFonts> TextLayoutManager::fonts() const {
  static const auto defaults = std::make_shared<const TextFonts>();
  return fontsSource_ != nullptr ? fontsSource_->textFonts() : defaults;
}

PangoLayoutPtr TextLayoutManager::createLayout(
    const AttributedString& attributedString,
    const ParagraphAttributes& paragraphAttributes,
    Float width) const {
  const auto textFonts = fonts();
  return buildLayout(
      attributedString,
      paragraphAttributes,
      width,
      textFonts->defaultFamily,
      textFonts->rendering,
      /*inlineViews=*/nullptr);
}

SharedEventEmitter TextLayoutManager::getEventEmitterAtPoint(
    PangoLayout* layout,
    const AttributedString& attributedString,
    Point point) const {
  int index = 0;
  int trailing = 0;
  if (!pango_layout_xy_to_index(
          layout,
          toPangoUnits(point.x),
          toPangoUnits(point.y),
          &index,
          &trailing)) {
    return nullptr;
  }
  // The layout's text is the fragments' texts, in order.
  size_t end = 0;
  for (const auto& fragment : attributedString.getFragments()) {
    end += layoutText(fragment).size();
    if (static_cast<size_t>(index) < end) {
      return fragment.isAttachment() ? nullptr
                                     : fragment.parentShadowView.eventEmitter;
    }
  }
  return nullptr;
}

std::vector<size_t> TextLayoutManager::fragmentEnds(
    const AttributedString& attributedString) const {
  std::vector<size_t> ends;
  size_t end = 0;
  for (const auto& fragment : attributedString.getFragments()) {
    end += layoutText(fragment).size();
    ends.push_back(end);
  }
  return ends;
}

PangoAttrList* TextLayoutManager::createTextAttributes(
    const TextAttributes& textAttributes) const {
  g_autoptr(PangoAttrList) attributes = pango_attr_list_new();
  insertTextAttributes(
      attributes,
      textAttributes,
      fonts()->defaultFamily,
      PANGO_ATTR_INDEX_FROM_TEXT_BEGINNING,
      PANGO_ATTR_INDEX_TO_TEXT_END);
  return g_steal_pointer(&attributes);
}

TextMeasurement TextLayoutManager::measure(
    const AttributedStringBox& attributedStringBox,
    const ParagraphAttributes& paragraphAttributes,
    const TextLayoutContext& layoutContext,
    const LayoutConstraints& layoutConstraints) const {
  const auto& attributedString = attributedStringBox.getValue();
  const auto textFonts = fonts();
  auto measurement = textMeasureCache_.get(
      {.key =
           {.attributedString = attributedString,
            .paragraphAttributes = paragraphAttributes,
            .layoutConstraints = layoutConstraints,
            .pointScaleFactor = layoutContext.pointScaleFactor},
       .revision = textFonts->revision},
      [&] {
        std::vector<InlineView> inlineViews;
        auto layout = buildLayout(
            attributedString,
            paragraphAttributes,
            layoutConstraints.maximumSize.width,
            textFonts->defaultFamily,
            textFonts->rendering,
            &inlineViews);
        auto size = internal_roundTextMeasurementToPixelGrid(
            measureLayout(layout.get(), paragraphAttributes),
            layoutContext.pointScaleFactor);
        widenToKeepLineBreaks(
            layout.get(), size, layoutContext.pointScaleFactor);
        // Text that wraps takes the whole width it may, as on Android and
        // iOS, unless it asks for its longest line's
        // (experimental_textWidthMode).
        if (paragraphAttributes.textWidthMode == TextWidthMode::Auto &&
            (pango_layout_is_wrapped(layout.get()) ||
             pango_layout_is_ellipsized(layout.get()))) {
          size.width =
              std::max(size.width, layoutConstraints.maximumSize.width);
        }
        return TextMeasurement{
            .size = size,
            .attachments = measureAttachments(layout.get(), inlineViews)};
      });
  measurement.size = layoutConstraints.clamp(measurement.size);
  return measurement;
}

LinesMeasurements TextLayoutManager::measureLines(
    const AttributedStringBox& attributedStringBox,
    const ParagraphAttributes& paragraphAttributes,
    const Size& size) const {
  const auto& attributedString = attributedStringBox.getValue();
  const auto textFonts = fonts();
  return lineMeasureCache_.get(
      {.key =
           {.attributedString = attributedString,
            .paragraphAttributes = paragraphAttributes,
            .size = size},
       .revision = textFonts->revision},
      [&] {
        auto layout = buildLayout(
            attributedString,
            paragraphAttributes,
            size.width,
            textFonts->defaultFamily,
            textFonts->rendering,
            /*inlineViews=*/nullptr);
        const char* text = pango_layout_get_text(layout.get());
        const int lineCount =
            visibleLineCount(layout.get(), paragraphAttributes);

        LinesMeasurements lines;
        g_autoptr(PangoLayoutIter) iter = pango_layout_get_iter(layout.get());
        for (int index = 0; index < lineCount; ++index) {
          PangoLayoutLine* line = pango_layout_iter_get_line_readonly(iter);
          PangoRectangle logical;
          pango_layout_iter_get_line_extents(iter, nullptr, &logical);
          const int baseline = pango_layout_iter_get_baseline(iter);

          Float capHeight = 0;
          Float xHeight = 0;
          if (line->runs != nullptr) {
            PangoFont* font = static_cast<PangoGlyphItem*>(line->runs->data)
                                  ->item->analysis.font;
            capHeight = fontMetric(font, HB_OT_METRICS_TAG_CAP_HEIGHT);
            xHeight = fontMetric(font, HB_OT_METRICS_TAG_X_HEIGHT);
          }

          lines.emplace_back(
              std::string(text + line->start_index, line->length),
              Rect{
                  .origin =
                      {.x = fromPangoUnits(logical.x),
                       .y = fromPangoUnits(logical.y)},
                  .size =
                      {.width = fromPangoUnits(logical.width),
                       .height = fromPangoUnits(logical.height)}},
              /*descender=*/
              fromPangoUnits(logical.y + logical.height - baseline),
              capHeight,
              /*ascender=*/fromPangoUnits(baseline - logical.y),
              xHeight);
          pango_layout_iter_next_line(iter);
        }
        return lines;
      });
}

} // namespace facebook::react
