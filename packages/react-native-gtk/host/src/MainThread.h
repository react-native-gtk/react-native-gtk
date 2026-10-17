#pragma once

#include <functional>

namespace rngtk {

// Runs `task` on the GTK main thread: immediately when called from it,
// otherwise on the next iteration of its main loop. GTK may only be used from
// that thread, while React Native mounts from its JavaScript thread.
void runOnMainThread(std::function<void()> task);

} // namespace rngtk
