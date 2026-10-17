#pragma once

#include "SurfacePointerHandler.h"
#include "SurfaceTouchHandler.h"
#include "TextInputController.h"
#include "ViewWidget.h"

#include <gtk/gtk.h>
#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewShadowNode.h>
#include <react/renderer/uimanager/IMountingManager.h>
#include <react/timing/primitives.h>

#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <unordered_map>
#include <vector>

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

  // `contextContainer` is React Native's, for the text layout of text
  // inputs.
  explicit GtkMountingManager(
      std::shared_ptr<const ContextContainer> contextContainer);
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

  // Finds the views under `point`, in the surface's coordinates, from the
  // deepest to the surface's root. Call on the main thread.
  std::vector<PointerTarget> findPointerTargets(
      SurfaceId surfaceId,
      Point point) const;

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
  // Mounts queued transactions in order. Call on the main thread.
  void mountPendingTransactions();

  void applyMount(
      SurfaceId surfaceId,
      const MountingTransaction& mountingTransaction);

  void applyMutation(const ShadowViewMutation& mutation);

  // Applies a view's latest props, layout, state and event emitter.
  void updateView(GtkWidget* widget, const ShadowView& shadowView);

  void onScroll(Tag tag, const ScrollMetrics& metrics);

  void runCommand(
      Tag tag,
      const std::string& commandName,
      const folly::dynamic& args);

  struct ScrollViewInfo {
    std::shared_ptr<const ScrollViewShadowNode::ConcreteState> state;
    std::shared_ptr<const ScrollViewEventEmitter> eventEmitter;
    // The shortest time between two onScroll events.
    HighResDuration scrollEventThrottle;
    std::optional<HighResTimeStamp> lastScrollEventTime;
  };

  // Owned references to every view's widget, by tag. A surface's root view
  // has the surface's ID as its tag.
  std::unordered_map<Tag, GtkWidget*> views_;

  // Where each view's touch events go, by tag.
  std::unordered_map<Tag, SharedTouchEventEmitter> eventEmitters_;
  // The pointer events each view listens to, by tag.
  std::unordered_map<Tag, ViewEvents> viewEvents_;

  std::unordered_map<Tag, ScrollViewInfo> scrollViews_;

  std::shared_ptr<const TextLayoutManager> textLayoutManager_;
  std::unordered_map<Tag, std::unique_ptr<TextInputController>> textInputs_;

  struct PendingTransaction {
    SurfaceId surfaceId;
    MountingTransaction transaction;
  };
  // Committed transactions not mounted yet, oldest first.
  std::deque<PendingTransaction> pendingTransactions_;
  std::mutex pendingTransactionsMutex_;
  // Whether mountPendingTransactions is running. Main thread only.
  bool isMounting_{false};

  SchedulerTaskExecutor schedulerTaskExecutor_;
  std::mutex schedulerTaskExecutorMutex_;
};

} // namespace rngtk
