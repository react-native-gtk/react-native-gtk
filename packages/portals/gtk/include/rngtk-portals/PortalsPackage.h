#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::portals {

// The desktop's portals, for src/: the Notification module, and the
// application's action that notifications' responses come through.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::portals
