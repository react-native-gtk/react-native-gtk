#include "components/GtkTheme.h"

#include "components/GtkTheme.generated.h"

#include <algorithm>

namespace rngtk {

namespace {

class GtkTheme final : public Theme {
 public:
  std::optional<GdkRGBA> color(std::string_view name, ThemeVariant variant)
      const override {
    const auto& colors = generated::kGtkThemeColors;
    const auto* found = std::lower_bound(
        colors.begin(),
        colors.end(),
        name,
        [](const generated::GtkThemeColor& color, std::string_view name) {
          return color.name < name;
        });
    if (found == colors.end() || found->name != name) {
      return std::nullopt;
    }
    return found->variants.at(variant.index());
  }

  float placeholderOpacity(ThemeVariant variant) const override {
    return generated::kGtkPlaceholderOpacity.at(variant.index());
  }
};

} // namespace

std::shared_ptr<const Theme> createGtkTheme() {
  return std::make_shared<GtkTheme>();
}

} // namespace rngtk
