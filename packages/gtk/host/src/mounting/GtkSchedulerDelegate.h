#pragma once

#include "mounting/GtkMountingManager.h"

#include <react/renderer/scheduler/SchedulerDelegate.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// What a React instance's scheduler tells the platform, as Android's
// FabricUIManagerBinding hears it: its transactions and commands go to the
// mounting manager, which the instances share. React Native calls it on the
// JavaScript thread, and on the main thread for synchronous commits.
class GtkSchedulerDelegate : public SchedulerDelegate {
 public:
  explicit GtkSchedulerDelegate(
      std::shared_ptr<GtkMountingManager> mountingManager);

  void schedulerDidFinishTransaction(
      const std::shared_ptr<const MountingCoordinator>& mountingCoordinator)
      override {}
  void schedulerShouldRenderTransactions(
      const std::shared_ptr<const MountingCoordinator>& mountingCoordinator)
      override;
  // Only with commit branching, which the host keeps off.
  void schedulerShouldMergeReactRevision(SurfaceId /*surfaceId*/) override {}
  void schedulerDidRequestPreliminaryViewAllocation(
      const ShadowNode& /*shadowNode*/) override {}
  void schedulerDidDispatchCommand(
      const ShadowView& shadowView,
      const std::string& commandName,
      const folly::dynamic& args) override;
  void schedulerDidSetIsJSResponder(
      const ShadowView& /*shadowView*/,
      bool /*isJSResponder*/,
      bool /*blockNativeResponder*/) override {}
  // Sends it to the mounting manager on the main thread.
  void schedulerDidSendAccessibilityEvent(
      const ShadowView& shadowView,
      const std::string& eventType) override;
  void schedulerShouldSynchronouslyUpdateViewOnUIThread(
      Tag tag,
      const folly::dynamic& props) override;
  void schedulerDidUpdateShadowTree(
      const std::unordered_map<Tag, folly::dynamic>& /*tagToProps*/) override {}
  void schedulerDidCaptureViewSnapshot(Tag /*tag*/, SurfaceId /*surfaceId*/)
      override {}
  void schedulerDidSetViewSnapshot(
      Tag /*sourceTag*/,
      Tag /*targetTag*/,
      SurfaceId /*surfaceId*/) override {}
  void schedulerDidClearPendingSnapshots() override {}

 private:
  std::shared_ptr<GtkMountingManager> mountingManager_;
};

} // namespace rngtk
