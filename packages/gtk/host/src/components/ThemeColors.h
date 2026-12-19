#pragma once

#include "components/Theme.h"

#include <functional>

namespace rngtk {

// The variant of the theme that applies now, as GTK's settings say, which
// libadwaita's style manager sets. Main thread only.
ThemeVariant currentThemeVariant();

// Gives PlatformColor's colors their values from the theme, and `onChanged`
// runs when any changes, as the color scheme, the contrast or the accent
// color does, for what shows them to take their new values. Main thread
// only, once libadwaita is initialized.
void startThemeColors(std::function<void()> onChanged);

// Gives the colors parsed since it last ran their values. Whatever brings
// parsed props to widgets calls it first: mounting, and synchronous updates.
// Main thread only.
void readNewThemeColors();

} // namespace rngtk
