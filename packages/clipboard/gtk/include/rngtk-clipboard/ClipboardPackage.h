#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::clipboard {

// The desktop's clipboard, for src/: the RNGtkClipboard module.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::clipboard
