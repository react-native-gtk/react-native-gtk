#include "MainThread.h"

#include <glib.h>

namespace rngtk {

void runOnMainThread(std::function<void()> task) {
  using Task = std::function<void()>;
  g_main_context_invoke_full(
      nullptr,
      G_PRIORITY_DEFAULT,
      [](gpointer data) -> gboolean {
        (*static_cast<Task*>(data))();
        return G_SOURCE_REMOVE;
      },
      new Task(std::move(task)),
      [](gpointer data) { delete static_cast<Task*>(data); });
}

} // namespace rngtk
