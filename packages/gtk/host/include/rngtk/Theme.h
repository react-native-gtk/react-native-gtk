#pragma once

// What the host draws with from the app's stylesheet: PlatformColor's colors,
// the placeholders' opacity, and how it styles its buttons the theme has no
// style class for. The values are generated from the stylesheets GTK and
// libadwaita ship, never read from widgets. Part of the host's public API,
// versioned with the platform.

#include <gtk/gtk.h>

#include <cstddef>
#include <optional>
#include <string>
#include <string_view>

namespace rngtk {

// Which of a stylesheet's variants applies, as GTK's media queries pick its
// rules: GTK's settings say, which libadwaita's style manager sets in an
// Adwaita app.
struct ThemeVariant {
  bool dark{false};
  bool highContrast{false};

  // Its place in the generated tables: light, dark, high contrast, then dark
  // high contrast.
  constexpr size_t index() const {
    return (dark ? 1 : 0) + (highContrast ? 2 : 0);
  }
};

// The app's stylesheet's values: GTK's own theme's, or a package's, such as
// libadwaita's (ApplicationConfig::theme). Called on the main thread, but for
// normalIconSize.
class Theme {
 public:
  virtual ~Theme() = default;

  // The color of `name`, a stylesheet variable's name without its dashes, as
  // PlatformColor names it, in `variant`, or none if the theme has none.
  virtual std::optional<GdkRGBA> color(
      std::string_view name,
      ThemeVariant variant) const = 0;

  // The opacity a text input's placeholder has in `variant`, which the host
  // draws in the theme's text color.
  virtual float placeholderOpacity(ThemeVariant variant) const = 0;

  // The outline a focused link in text has in `variant`, around the link's
  // text, as a label's: its color, its width, and how far out from the text
  // it starts, inside it for less than zero.
  struct Outline {
    GdkRGBA color;
    float width;
    float offset;
  };
  virtual Outline focusedLinkOutline(ThemeVariant variant) const = 0;

  // The size of an icon at GTK's normal size (.normal-icons), the same in
  // each variant, which icons take without one of their own. A constant, read
  // on any thread.
  virtual float normalIconSize() const = 0;

  // How a button is filled with `color` in `variant`, as Button's `color`
  // asks: a style class it takes in place of its appearance's, or null, and
  // rules for kWidgetStyleSelector (rngtk/WidgetStyle.h). Its text and its
  // feedback are the theme's, where its stylesheet has a way to give them.
  struct ButtonFill {
    const char* styleClass;
    std::string css;
  };
  virtual ButtonFill buttonFill(const GdkRGBA& color, ThemeVariant variant)
      const = 0;

  // A button's child that shows an icon beside a label, as the theme lays
  // them out, for a GtkButton or a GtkMenuButton, which hold one or the other.
  virtual GtkWidget* createButtonContent(
      const char* iconName,
      const char* label) const = 0;
};

} // namespace rngtk
