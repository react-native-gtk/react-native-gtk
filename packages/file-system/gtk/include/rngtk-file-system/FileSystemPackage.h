#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::file_system {

// Files and directories, for src/: the FileSystem module, with the app's
// directories.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::file_system
