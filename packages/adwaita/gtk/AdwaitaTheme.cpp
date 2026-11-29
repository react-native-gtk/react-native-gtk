#include "AdwaitaTheme.h"

#include "AdwaitaTheme.generated.h"

#include <adwaita.h>

#include <algorithm>

namespace rngtk::adwaita {

namespace {

using generated::ColorSource;

GdkRGBA accentColor() {
  g_autoptr(GdkRGBA) accent = adw_style_manager_get_accent_color_rgba(
      adw_style_manager_get_default());
  return *accent;
}

GdkRGBA standalone(const GdkRGBA& background, ThemeVariant variant) {
  GdkRGBA color;
  adw_rgba_to_standalone(&background, variant.dark, &color);
  return color;
}

class AdwaitaTheme final : public Theme {
 public:
  std::optional<GdkRGBA> color(std::string_view name, ThemeVariant variant)
      const override {
    const auto& colors = generated::kAdwaitaThemeColors;
    const auto* found = std::lower_bound(
        colors.begin(),
        colors.end(),
        name,
        [](const generated::AdwaitaThemeColor& color, std::string_view name) {
          return color.name < name;
        });
    if (found == colors.end() || found->name != name) {
      return std::nullopt;
    }
    const GdkRGBA& value = found->variants.at(variant.index());
    switch (found->source) {
      case ColorSource::Fixed:
        return value;
      case ColorSource::Accent:
        return accentColor();
      case ColorSource::Standalone:
        return standalone(value, variant);
      case ColorSource::AccentStandalone:
        return standalone(accentColor(), variant);
    }
    return std::nullopt;
  }

  float placeholderOpacity(ThemeVariant variant) const override {
    return generated::kAdwaitaPlaceholderOpacity.at(variant.index());
  }
};

} // namespace

std::shared_ptr<const Theme> createAdwaitaTheme() {
  return std::make_shared<AdwaitaTheme>();
}

} // namespace rngtk::adwaita
