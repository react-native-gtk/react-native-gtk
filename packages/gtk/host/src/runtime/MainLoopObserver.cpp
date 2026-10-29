#include "runtime/MainLoopObserver.h"

namespace rngtk {

using namespace facebook::react;

namespace {

struct ObserverSource {
  GSource source;
  const MainLoopObserver* observer;
  // A copy of the observer's owner, which RunLoopObserver requires locked
  // while it is used, as iOS's run loop handler keeps one.
  RunLoopObserver::WeakOwner* owner;
};

// The source never has anything to dispatch.
gboolean dispatchObserver(
    GSource* /*source*/,
    GSourceFunc /*callback*/,
    gpointer /*data*/) {
  return G_SOURCE_CONTINUE;
}

void finalizeObserver(GSource* source) {
  delete reinterpret_cast<ObserverSource*>(source)->owner;
}

} // namespace

MainLoopObserver::MainLoopObserver(Activity activities, const WeakOwner& owner)
    : RunLoopObserver(activities, owner) {}

MainLoopObserver::~MainLoopObserver() noexcept {
  stopObserving();
}

bool MainLoopObserver::isOnRunLoopThread() const noexcept {
  return g_main_context_is_owner(g_main_context_default()) != FALSE;
}

gboolean MainLoopObserver::prepare(GSource* source, gint* timeout) {
  *timeout = -1;
  auto* observerSource = reinterpret_cast<ObserverSource*>(source);
  if (auto owner = observerSource->owner->lock()) {
    observerSource->observer->activityDidChange(Activity::BeforeWaiting);
  }
  return FALSE;
}

void MainLoopObserver::startObserving() const noexcept {
  static GSourceFuncs funcs{
      .prepare = prepare,
      .check = nullptr,
      .dispatch = dispatchObserver,
      .finalize = finalizeObserver};
  source_ = g_source_new(&funcs, sizeof(ObserverSource));
  auto* observerSource = reinterpret_cast<ObserverSource*>(source_);
  observerSource->observer = this;
  observerSource->owner = new WeakOwner(owner_);
  // Prepared first, so a source that is already ready does not skip it.
  g_source_set_priority(source_, G_PRIORITY_HIGH);
  g_source_set_static_name(source_, "React Native main loop observer");
  g_source_attach(source_, nullptr);
}

void MainLoopObserver::stopObserving() const noexcept {
  if (source_ == nullptr) {
    return;
  }
  g_source_destroy(source_);
  g_source_unref(source_);
  source_ = nullptr;
}

} // namespace rngtk
