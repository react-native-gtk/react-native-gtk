#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk {

// Makes the app an Adwaita app: an AdwApplication, which loads libadwaita's
// stylesheet, so GTK's widgets in the app look as in GNOME's apps, and whose
// style manager sets the color scheme Appearance.setColorScheme asks for.
std::unique_ptr<Package> createAdwaitaPackage();

} // namespace rngtk
