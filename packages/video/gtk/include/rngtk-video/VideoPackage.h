#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::video {

// Video, for src/: players, played with GStreamer, and the views that show
// them.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::video
