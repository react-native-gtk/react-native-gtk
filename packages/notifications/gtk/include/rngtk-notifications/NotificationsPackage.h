#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace rngtk::notifications {

// The desktop's notifications, for src/: the Notification module, and the
// application's action that notifications' responses come through.
std::unique_ptr<Package> createPackage();

} // namespace rngtk::notifications
