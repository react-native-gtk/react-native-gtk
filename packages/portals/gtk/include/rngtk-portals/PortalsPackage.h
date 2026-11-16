#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::portals {

// The desktop's portals, for src/: the Notification module.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::portals
