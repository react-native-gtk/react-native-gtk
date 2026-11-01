#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace flatpak_package {

std::unique_ptr<rngtk::Package> createPackage();

} // namespace flatpak_package
