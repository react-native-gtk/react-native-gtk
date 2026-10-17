#pragma once

#include <react/renderer/uimanager/IMountingManager.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// Receives React Native's mounting transactions: the changes to apply to the
// native views after each commit. For now it prints them; drawing them with
// GTK comes next.
class GtkMountingManager
    : public IMountingManager,
      public std::enable_shared_from_this<GtkMountingManager> {
 public:
  void executeMount(
      SurfaceId surfaceId,
      MountingTransaction&& mountingTransaction) override;

  void dispatchCommand(
      const ShadowView& shadowView,
      const std::string& commandName,
      const folly::dynamic& args) override;

  ComponentRegistryFactory getComponentRegistryFactory() override;

  void setSchedulerTaskExecutor(
      SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept override;

 private:
  void applyMount(
      SurfaceId surfaceId,
      const MountingTransaction& mountingTransaction);

  SchedulerTaskExecutor schedulerTaskExecutor_;
};

} // namespace rngtk
