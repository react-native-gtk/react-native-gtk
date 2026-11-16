#pragma once

#include <functional>

namespace rngtk {

// Reads PlatformColor's colors from the theme's stylesheet, and `onChanged`
// runs when any changes, for what shows them to take their new values. Main
// thread only.
void startThemeColors(std::function<void()> onChanged);

// Gives the colors parsed since it last ran their values. Whatever brings
// parsed props to widgets calls it first: mounting, and synchronous updates.
// Main thread only.
void readNewThemeColors();

// Has the colors read again, as when the theme changed. GTK's settings already
// do; a package calls it for what else changes the stylesheet, as libadwaita's
// accent color does. Main thread only.
void refreshThemeColors();

} // namespace rngtk
