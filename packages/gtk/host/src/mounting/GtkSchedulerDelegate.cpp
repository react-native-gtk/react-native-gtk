#include "mounting/GtkSchedulerDelegate.h"

namespace rngtk {

GtkSchedulerDelegate::GtkSchedulerDelegate(
    std::shared_ptr<GtkMountingManager> mountingManager)
    : mountingManager_(std::move(mountingManager)) {}

void GtkSchedulerDelegate::schedulerShouldRenderTransactions(
    const std::shared_ptr<const MountingCoordinator>& mountingCoordinator) {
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
  mountingManager_->dispatchCommand(shadowView, commandName, args);
}

void GtkSchedulerDelegate::schedulerShouldSynchronouslyUpdateViewOnUIThread(
    Tag tag,
    const folly::dynamic& props) {
  mountingManager_->synchronouslyUpdateViewOnUIThread(tag, props);
}

} // namespace rngtk
