#pragma once

// What the host draws with from libadwaita's stylesheet: PlatformColor's
// colors, the placeholders' opacity, and how it styles what the stylesheet has
// no style class for. The values are generated from the stylesheet libadwaita
// ships (Theme.generated.h), never read from widgets, with the accent the user
// picked from its style manager. Main thread only, but for normalIconSize.

#include <gtk/gtk.h>

#include <cstddef>
#include <optional>
#include <string>
#include <string_view>

namespace rngtk {

// Which of the stylesheet's variants applies, as GTK's media queries pick its
// rules: GTK's settings say, which libadwaita's style manager sets.
struct ThemeVariant {
  bool dark{false};
  bool highContrast{false};

  // Its place in the generated tables: light, dark, high contrast, then dark
  // high contrast.
  constexpr size_t index() const {
    return (dark ? 1 : 0) + (highContrast ? 2 : 0);
  }
};

// The color of `name`, a stylesheet variable's name without its dashes, as
// PlatformColor names it, in `variant`, or none if the stylesheet has none.
std::optional<GdkRGBA> themeColor(std::string_view name, ThemeVariant variant);

// The opacity a text input's placeholder has in `variant`, which the host
// draws in the theme's text color.
float placeholderOpacity(ThemeVariant variant);

// The outline a focused link in text has in `variant`, around the link's
// text, as a label's: its color, its width, and how far out from the text it
// starts, inside it for less than zero.
struct Outline {
  GdkRGBA color;
  float width;
  float offset;
};
Outline focusedLinkOutline(ThemeVariant variant);

// The size of an icon at GTK's normal size (.normal-icons), the same in each
// variant, which icons take without one of their own. A constant, read on any
// thread.
float normalIconSize();

// How a button is filled with `color`, as Button's `color` asks: a style
// class it takes in place of its appearance's, and rules for
// kWidgetStyleSelector (rngtk/WidgetStyle.h). Its text and its feedback are
// the stylesheet's.
struct ButtonFill {
  const char* styleClass;
  std::string css;
};
ButtonFill buttonFill(const GdkRGBA& color);

// A button's child that shows an icon beside a label, as the stylesheet lays
// them out, for a GtkButton or a GtkMenuButton, which hold one or the other.
GtkWidget* createButtonContent(const char* iconName, const char* label);

} // namespace rngtk
