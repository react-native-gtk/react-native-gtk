#include "MainThread.h"

namespace rngtk {

namespace {

using Task = std::function<void()>;

struct ObserverSource {
  GSource source;
  Task* beforeWaiting;
};

// GLib prepares its sources before it polls for events, so this runs on every
// iteration. The source never has anything to dispatch.
gboolean prepareObserver(GSource* source, gint* timeout) {
  *timeout = -1;
  (*reinterpret_cast<ObserverSource*>(source)->beforeWaiting)();
  return FALSE;
}

gboolean dispatchObserver(
    GSource* /*source*/,
    GSourceFunc /*callback*/,
    gpointer /*data*/) {
  return G_SOURCE_CONTINUE;
}

void finalizeObserver(GSource* source) {
  delete reinterpret_cast<ObserverSource*>(source)->beforeWaiting;
}

GSourceFuncs observerFuncs{
    .prepare = prepareObserver,
    .check = nullptr,
    .dispatch = dispatchObserver,
    .finalize = finalizeObserver};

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

guint observeMainLoop(Task beforeWaiting) {
  GSource* source = g_source_new(&observerFuncs, sizeof(ObserverSource));
  reinterpret_cast<ObserverSource*>(source)->beforeWaiting =
      new Task(std::move(beforeWaiting));
  // Prepared first, so a source that is already ready does not skip it.
  g_source_set_priority(source, G_PRIORITY_HIGH);
  g_source_set_static_name(source, "React Native event beat");
  const guint id = g_source_attach(source, nullptr);
  g_source_unref(source);
  return id;
}

} // namespace rngtk
