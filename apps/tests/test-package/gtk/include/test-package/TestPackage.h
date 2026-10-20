#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace testpackage {

// The tests' native package, which provides the TestPackage module and the
// TestButton component.
std::unique_ptr<rngtk::Package> createTestPackage();

} // namespace testpackage
