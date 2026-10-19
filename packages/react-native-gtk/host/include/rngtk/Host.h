#pragma once

// Runs a React Native app on GTK. Part of the host's public API, versioned
// with the platform.

#include <rngtk/Package.h>

#include <memory>
#include <vector>

namespace rngtk {

// Runs the app the command line names, as rngtk-host does (see Options.h),
// with what `packages` add. Returns the process's exit status.
int runHost(
    int argc,
    char** argv,
    std::vector<std::unique_ptr<Package>> packages);

} // namespace rngtk
