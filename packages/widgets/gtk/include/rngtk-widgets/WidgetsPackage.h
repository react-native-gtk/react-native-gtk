#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::widgets {

// GTK's and libadwaita's widgets, as components, and the modules they use:
// the desktop's fonts, and the icons Svg shows.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::widgets
