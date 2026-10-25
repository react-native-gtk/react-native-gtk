#pragma once

#include "mounting/GtkMountingManager.h"

#include <react/renderer/scheduler/SchedulerDelegate.h>
#include <react/renderer/uimanager/UIManager.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// What a React instance's scheduler tells the platform, as Android's
// FabricUIManagerBinding hears it: its transactions and commands go to the
// mounting manager, which the instances share, and its React revisions merge
// into the instance's shadow trees. React Native calls it on the JavaScript
// thread, and on the main thread for synchronous commits.
class GtkSchedulerDelegate : public SchedulerDelegate {
 public:
  explicit GtkSchedulerDelegate(
      std::shared_ptr<GtkMountingManager> mountingManager);

  // The instance's UI manager, once its scheduler exists.
  void setUIManager(std::shared_ptr<UIManager> uiManager);

  void schedulerDidFinishTransaction(
      const std::shared_ptr<const MountingCoordinator>& mountingCoordinator)
      override {}
  void schedulerShouldRenderTransactions(
      const std::shared_ptr<const MountingCoordinator>& mountingCoordinator)
      override;
  void schedulerShouldMergeReactRevision(SurfaceId surfaceId) override;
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
  void schedulerDidSendAccessibilityEvent(
      const ShadowView& /*shadowView*/,
      const std::string& /*eventType*/) override {}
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
  std::shared_ptr<UIManager> uiManager_;
};

} // namespace rngtk
