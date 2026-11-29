#include "components/GtkTheme.h"

#include "components/GtkTheme.generated.h"

#include <rngtk/WidgetStyle.h>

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

  Outline focusedLinkOutline(ThemeVariant variant) const override {
    const auto& outline = generated::kGtkFocusedLinkOutline.at(variant.index());
    return {
        .color = outline.color,
        .width = outline.width,
        .offset = outline.offset};
  }

  float normalIconSize() const override {
    return generated::kGtkNormalIconSize;
  }

  // GTK's theme colors each state of its buttons itself, with no variable
  // for the color: the button is filled with it in every state, with the
  // accent's text color.
  ButtonFill buttonFill(const GdkRGBA& color, ThemeVariant variant)
      const override {
    // Which the generated table has.
    const GdkRGBA text = *this->color("accent-fg-color", variant);
    return {
        .styleClass = nullptr,
        .css = std::string(kWidgetStyleSelector) +
            " { background-color: " + cssColor(color) +
            "; background-image: none; color: " + cssColor(text) + "; }"};
  }

  // A box with no spacing of its own: GTK's own theme has none for an icon
  // beside a button's label, as GtkButton holds one or the other.
  GtkWidget* createButtonContent(const char* iconName, const char* label)
      const override {
    GtkWidget* content = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_widget_set_halign(content, GTK_ALIGN_CENTER);
    gtk_box_append(GTK_BOX(content), gtk_image_new_from_icon_name(iconName));
    gtk_box_append(GTK_BOX(content), gtk_label_new(label));
    return content;
  }
};

} // namespace

std::shared_ptr<const Theme> createGtkTheme() {
  return std::make_shared<GtkTheme>();
}

} // namespace rngtk
