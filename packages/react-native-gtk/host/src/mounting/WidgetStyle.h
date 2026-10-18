#pragma once

#include <gtk/gtk.h>

#include <string>

namespace rngtk {

// The selector that `css` passed to setWidgetStyle styles.
inline constexpr char kWidgetStyleSelector[] = ".rngtk-style";

// Styles `widget` with `css`, rules for kWidgetStyleSelector, through one
// stylesheet for the display, as GTK 4 styles widgets: each distinct style
// becomes a class of that stylesheet. Empty `css` removes the style. Main
// thread only.
void setWidgetStyle(GtkWidget* widget, const std::string& css);

// `color` as CSS.
std::string cssColor(const GdkRGBA& color);

} // namespace rngtk
