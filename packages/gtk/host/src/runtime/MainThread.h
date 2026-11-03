#pragma once

#include <glib.h>
#include <rngtk/MainThread.h>

#include <functional>

namespace rngtk {

// Runs `task` on the thread that owns `context`: immediately when called from
// it, otherwise on the next iteration of its main loop.
void runInContext(GMainContext* context, std::function<void()> task);

} // namespace rngtk
