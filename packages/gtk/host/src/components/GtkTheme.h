#pragma once

#include <rngtk/Theme.h>

#include <memory>

namespace rngtk {

// GTK's own theme's values, generated from its stylesheets
// (GtkTheme.generated.h): the app's theme unless a package gives one.
std::shared_ptr<const Theme> createGtkTheme();

// Makes `theme` the app's (currentTheme), as the app starts, before any
// color is read. Main thread only.
void setAppTheme(std::shared_ptr<const Theme> theme);

} // namespace rngtk
