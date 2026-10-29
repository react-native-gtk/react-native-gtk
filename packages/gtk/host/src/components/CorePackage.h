#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk {

// The package of React Native's core components that the host supports,
// which every app links first, as Android's apps list MainReactPackage.
std::unique_ptr<Package> createCorePackage();

} // namespace rngtk
