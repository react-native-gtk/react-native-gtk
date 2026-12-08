#pragma once

#include "mounting/GtkMountingManager.h"

#include <react/renderer/scheduler/SchedulerDelegate.h>

#include <atomic>
#include <memory>

namespace rngtk {

// What a React instance's scheduler tells the platform, as Android's
// FabricUIManagerBinding hears it: its transactions and commands go to the
// mounting manager, which the instances share. React Native calls it on the
// JavaScript thread, and on the main thread for synchronous commits.
class GtkSchedulerDelegate : public facebook::react::SchedulerDelegate {
 public:
  explicit GtkSchedulerDelegate(
      std::shared_ptr<GtkMountingManager> mountingManager);

  // Ignores what the scheduler still sends: its transactions, commands and
  // accessibility events, which name views by tags the next instance's views
  // take again. Its instance's JavaScript thread, which runs on until it
  // quits, can call this after the scheduler has gone, with a rendering
  // update it queued, so this object outlives that thread.
  void detach() {
    detached_ = true;
  }

  void schedulerDidFinishTransaction(
      const std::shared_ptr<const facebook::react::MountingCoordinator>&
          mountingCoordinator) override {}
  void schedulerShouldRenderTransactions(
      const std::shared_ptr<const facebook::react::MountingCoordinator>&
          mountingCoordinator) override;
  // Only with commit branching, which the host keeps off.
  void schedulerShouldMergeReactRevision(
      facebook::react::SurfaceId /*surfaceId*/) override {}
  void schedulerDidRequestPreliminaryViewAllocation(
      const facebook::react::ShadowNode& /*shadowNode*/) override {}
  void schedulerDidDispatchCommand(
      const facebook::react::ShadowView& shadowView,
      const std::string& commandName,
      const folly::dynamic& args) override;
  void schedulerDidSetIsJSResponder(
      const facebook::react::ShadowView& /*shadowView*/,
      bool /*isJSResponder*/,
      bool /*blockNativeResponder*/) override {}
  // Sends it to the mounting manager on the main thread.
  void schedulerDidSendAccessibilityEvent(
      const facebook::react::ShadowView& shadowView,
      const std::string& eventType) override;
  void schedulerShouldSynchronouslyUpdateViewOnUIThread(
      facebook::react::Tag tag,
      const folly::dynamic& props) override;
  void schedulerDidUpdateShadowTree(
      const std::unordered_map<
          facebook::react::Tag,
          folly::dynamic>& /*tagToProps*/) override {}
  void schedulerDidCaptureViewSnapshot(
      facebook::react::Tag /*tag*/,
      facebook::react::SurfaceId /*surfaceId*/) override {}
  void schedulerDidSetViewSnapshot(
      facebook::react::Tag /*sourceTag*/,
      facebook::react::Tag /*targetTag*/,
      facebook::react::SurfaceId /*surfaceId*/) override {}
  void schedulerDidClearPendingSnapshots() override {}

 private:
  std::shared_ptr<GtkMountingManager> mountingManager_;
  std::atomic<bool> detached_{false};
};

} // namespace rngtk
