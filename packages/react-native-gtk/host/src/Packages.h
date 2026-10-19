#pragma once

#include <rngtk/Package.h>

#include <react/nativemodule/TurboModuleProvider.h>

#include <memory>
#include <optional>
#include <vector>

namespace rngtk {

// The application hooks `packages` set, with the host's defaults for the
// others, or nothing, after printing why, when two packages set the same one.
std::optional<ApplicationConfig> configureApplication(
    const std::vector<std::unique_ptr<Package>>& packages);

// Provides the native modules of `packages`, which must outlive it: the
// first package's that has one.
facebook::react::TurboModuleProvider packageModuleProvider(
    const std::vector<std::unique_ptr<Package>>& packages);

} // namespace rngtk
