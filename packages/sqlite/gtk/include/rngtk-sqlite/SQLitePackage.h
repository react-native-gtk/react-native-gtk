#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::sqlite {

// SQLite's databases, for src/: the SQLite module.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::sqlite
