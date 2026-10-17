#include "GtkMountingManager.h"

#include "MainThread.h"

#include <react/renderer/scheduler/Scheduler.h>

#include <iostream>

namespace rngtk {

namespace {

std::string describe(const ShadowView& shadowView) {
  const auto& frame = shadowView.layoutMetrics.frame;
  return "#" + std::to_string(shadowView.tag) + " " +
      shadowView.componentName + " {x: " + std::to_string(frame.origin.x) +
      ", y: " + std::to_string(frame.origin.y) +
      ", width: " + std::to_string(frame.size.width) +
      ", height: " + std::to_string(frame.size.height) + "}";
}

} // namespace

void GtkMountingManager::executeMount(
    SurfaceId surfaceId,
    MountingTransaction&& mountingTransaction) {
  // Called on the JavaScript thread.
  auto transaction =
      std::make_shared<MountingTransaction>(std::move(mountingTransaction));
  runOnMainThread([weakThis = weak_from_this(), surfaceId, transaction] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->applyMount(surfaceId, *transaction);
    }
  });
}

void GtkMountingManager::applyMount(
    SurfaceId surfaceId,
    const MountingTransaction& mountingTransaction) {
  std::cout << "Mount on surface " << surfaceId << ":\n";
  for (const auto& mutation : mountingTransaction.getMutations()) {
    switch (mutation.type) {
      case ShadowViewMutation::Create:
        std::cout << "  create " << describe(mutation.newChildShadowView);
        break;
      case ShadowViewMutation::Delete:
        std::cout << "  delete " << describe(mutation.oldChildShadowView);
        break;
      case ShadowViewMutation::Insert:
        std::cout << "  insert " << describe(mutation.newChildShadowView)
                  << " into #" << mutation.parentTag << " at "
                  << mutation.index;
        break;
      case ShadowViewMutation::Remove:
        std::cout << "  remove " << describe(mutation.oldChildShadowView)
                  << " from #" << mutation.parentTag;
        break;
      case ShadowViewMutation::Update:
        std::cout << "  update " << describe(mutation.newChildShadowView);
        break;
    }
    std::cout << '\n';
  }
  std::cout.flush();

  if (schedulerTaskExecutor_) {
    schedulerTaskExecutor_(
        [surfaceId](Scheduler& scheduler) { scheduler.reportMount(surfaceId); });
  }
}

void GtkMountingManager::dispatchCommand(
    const ShadowView& shadowView,
    const std::string& commandName,
    const folly::dynamic& /*args*/) {
  std::cout << "Command " << commandName << " on " << describe(shadowView)
            << '\n';
}

ComponentRegistryFactory GtkMountingManager::getComponentRegistryFactory() {
  return getDefaultComponentRegistryFactory();
}

void GtkMountingManager::setSchedulerTaskExecutor(
    SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept {
  schedulerTaskExecutor_ = std::move(schedulerTaskExecutor);
}

} // namespace rngtk
