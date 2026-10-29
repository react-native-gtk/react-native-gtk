#pragma once

#include <glib.h>

#include <functional>

namespace rngtk {

// Runs `task` on the thread that owns `context`: immediately when called from
// it, otherwise on the next iteration of its main loop.
void runInContext(GMainContext* context, std::function<void()> task);

// Runs `task` on the GTK main thread, like runInContext. GTK may only be used
// from that thread, while React Native mounts from its JavaScript thread.
void runOnMainThread(std::function<void()> task);

} // namespace rngtk
