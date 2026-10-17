#pragma once

#include "SurfaceTouchHandler.h"

#include <gtk/gtk.h>
#include <react/renderer/uimanager/IMountingManager.h>

#include <functional>
#include <memory>
#include <unordered_map>

namespace rngtk {

using namespace facebook::react;

// Applies React Native's mounting transactions to GTK widgets: one widget per
// view, created, moved, updated and destroyed as each transaction says.
// React Native calls it on its JavaScript thread; widgets are only touched on
// the GTK main thread.
class GtkMountingManager
    : public IMountingManager,
      public std::enable_shared_from_this<GtkMountingManager> {
 public:
  using SurfaceResizeCallback = std::function<void(int width, int height)>;

  ~GtkMountingManager() noexcept override;

  // Creates the widget that shows a surface. It takes its size from where
  // the caller puts it, and reports it through `onResize` so the surface can
  // be laid out to fit. Call on the main thread.
  GtkWidget* createSurfaceView(
      SurfaceId surfaceId,
      SurfaceResizeCallback onResize);

  // Finds the view that a touch at `point`, in the surface's coordinates,
  // goes to. Call on the main thread.
  std::optional<TouchTarget> findTouchTarget(SurfaceId surfaceId, Point point)
      const;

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

  void applyMutation(const ShadowViewMutation& mutation);

  // Owned references to every view's widget, by tag. A surface's root view
  // has the surface's ID as its tag.
  std::unordered_map<Tag, GtkWidget*> views_;

  // Where each view's touch events go, by tag.
  std::unordered_map<Tag, SharedTouchEventEmitter> eventEmitters_;

  SchedulerTaskExecutor schedulerTaskExecutor_;
};

} // namespace rngtk
