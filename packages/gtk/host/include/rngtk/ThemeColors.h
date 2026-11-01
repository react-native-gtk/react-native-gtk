#pragma once

#include <functional>

namespace rngtk {

// Reads PlatformColor's colors from the theme's stylesheet, and `onChanged`
// runs when any changes, for what shows them to take their new values. Main
// thread only.
void startThemeColors(std::function<void()> onChanged);

// Has the colors read again, as when the theme changed. GTK's settings already
// do; a package calls it for what else changes the stylesheet, as libadwaita's
// accent color does. Main thread only.
void refreshThemeColors();

} // namespace rngtk
