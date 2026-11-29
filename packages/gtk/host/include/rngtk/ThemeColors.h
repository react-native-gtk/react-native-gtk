#pragma once

#include <rngtk/Theme.h>

#include <functional>

namespace rngtk {

// The app's theme (ApplicationConfig::theme), set before the app runs, and
// the variant of it that applies now, as GTK's settings say. Main thread
// only, but for the theme's constants (Theme::normalIconSize).
const Theme& currentTheme();
ThemeVariant currentThemeVariant();

// Gives PlatformColor's colors their values from the app's theme, and
// `onChanged` runs when any changes, for what shows them to take their new
// values. Main thread only.
void startThemeColors(std::function<void()> onChanged);

// Gives the colors parsed since it last ran their values. Whatever brings
// parsed props to widgets calls it first: mounting, and synchronous updates.
// Main thread only.
void readNewThemeColors();

// Has the colors read again, as when the theme changed. GTK's settings already
// do, for the color scheme and the contrast; a package calls it for what else
// changes its theme's colors, as libadwaita's accent color does. Main thread
// only.
void refreshThemeColors();

} // namespace rngtk
