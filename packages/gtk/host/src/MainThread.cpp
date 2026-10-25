#include "MainThread.h"

namespace rngtk {

namespace {

using Task = std::function<void()>;

} // namespace

void runInContext(GMainContext* context, Task task) {
  g_main_context_invoke_full(
      context,
      G_PRIORITY_DEFAULT,
      [](gpointer data) -> gboolean {
        (*static_cast<Task*>(data))();
        return G_SOURCE_REMOVE;
      },
      new Task(std::move(task)),
      [](gpointer data) { delete static_cast<Task*>(data); });
}

void runOnMainThread(Task task) {
  runInContext(nullptr, std::move(task));
}

} // namespace rngtk
