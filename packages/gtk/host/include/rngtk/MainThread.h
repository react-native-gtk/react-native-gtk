#pragma once

// Reaching GTK from other threads. Part of the host's public API, versioned
// with the platform.

#include <functional>

namespace rngtk {

// Runs `task` on the GTK main thread: immediately when called from it,
// otherwise on the next iteration of its main loop. GTK may only be used from
// that thread, while React Native mounts from its JavaScript thread, and
// native modules and libraries call back on threads of their own.
void runOnMainThread(std::function<void()> task);

} // namespace rngtk
