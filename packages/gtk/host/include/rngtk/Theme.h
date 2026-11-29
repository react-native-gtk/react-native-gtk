#pragma once

// The values the host draws with from the app's stylesheet: PlatformColor's
// colors and the placeholders' opacity. They are generated from the
// stylesheets GTK and libadwaita ship, never read from widgets. Part of the
// host's public API, versioned with the platform.

#include <gdk/gdk.h>

#include <cstddef>
#include <optional>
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
// libadwaita's (ApplicationConfig::theme). Called on the main thread.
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
};

} // namespace rngtk
