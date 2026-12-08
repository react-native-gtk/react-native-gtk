#include "mounting/GtkSchedulerDelegate.h"

#include "runtime/MainThread.h"

namespace rngtk {

using namespace facebook::react;

GtkSchedulerDelegate::GtkSchedulerDelegate(
    std::shared_ptr<GtkMountingManager> mountingManager)
    : mountingManager_(std::move(mountingManager)) {}

void GtkSchedulerDelegate::schedulerShouldRenderTransactions(
    const std::shared_ptr<const MountingCoordinator>& mountingCoordinator) {
  if (detached_) {
    return;
  }
  auto transaction = mountingCoordinator->pullTransaction();
  if (transaction && !transaction->getMutations().empty()) {
    mountingManager_->executeMount(
        mountingCoordinator->getSurfaceId(), std::move(*transaction));
  }
}

void GtkSchedulerDelegate::schedulerDidDispatchCommand(
    const ShadowView& shadowView,
    const std::string& commandName,
    const folly::dynamic& args) {
  if (detached_) {
    return;
  }
  mountingManager_->dispatchCommand(shadowView, commandName, args);
}

void GtkSchedulerDelegate::schedulerDidSendAccessibilityEvent(
    const ShadowView& shadowView,
    const std::string& eventType) {
  // Called on the JavaScript thread.
  if (detached_) {
    return;
  }
  runOnMainThread([weakMountingManager = std::weak_ptr(mountingManager_),
                   tag = shadowView.tag,
                   eventType] {
    if (auto mountingManager = weakMountingManager.lock()) {
      mountingManager->sendAccessibilityEvent(tag, eventType);
    }
  });
}

void GtkSchedulerDelegate::schedulerShouldSynchronouslyUpdateViewOnUIThread(
    Tag tag,
    const folly::dynamic& props) {
  mountingManager_->synchronouslyUpdateViewOnUIThread(tag, props);
}

} // namespace rngtk
