#pragma once

#include "input/SurfaceTouchHandler.h"
#include "mounting/ViewAccessibility.h"
#include "mounting/ViewWidget.h"

#include <gtk/gtk.h>
#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/mounting/MountingTransaction.h>
#include <react/renderer/mounting/ShadowView.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <rngtk/ComponentRegistry.h>
#include <rngtk/Package.h>

#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <unordered_map>
#include <vector>

namespace rngtk {

using namespace facebook::react;

// Applies React Native's mounting transactions to GTK widgets: one view per
// shadow view, created, moved, updated and destroyed as each transaction
// says, with the component view its component registers, if any. React
// Native calls it on its JavaScript thread, through each instance's
// GtkSchedulerDelegate; widgets are only touched on the GTK main thread.
class GtkMountingManager
    : public std::enable_shared_from_this<GtkMountingManager> {
 public:
  using SurfaceResizeCallback = std::function<void(int width, int height)>;
  // Runs a task with the React instance's scheduler.
  using SchedulerTask = std::function<void(Scheduler& scheduler)>;
  using SchedulerTaskExecutor = std::function<void(SchedulerTask&& task)>;

  // `contextContainer` is the host's, for the component views. Knows the
  // host's components, then those of `packages`.
  GtkMountingManager(
      const std::shared_ptr<const ContextContainer>& contextContainer,
      const std::vector<std::unique_ptr<Package>>& packages);
  ~GtkMountingManager() noexcept;
  GtkMountingManager(const GtkMountingManager&) = delete;
  GtkMountingManager& operator=(const GtkMountingManager&) = delete;

  // Creates the widget that shows a surface. It takes its size from where
  // the caller puts it, and reports it through `onResize`, if set. Call on
  // the main thread.
  GtkWidget* createSurfaceView(
      SurfaceId surfaceId,
      SurfaceResizeCallback onResize);

  // Finds the view that a touch or the pointer at `point`, in the surface's
  // coordinates, goes to. Call on the main thread.
  std::optional<TouchTarget> findTouchTarget(SurfaceId surfaceId, Point point)
      const;

  // Whether the view `tag` is `ancestor` or inside it. Call on the main
  // thread.
  bool isViewInside(Tag tag, Tag ancestor) const;

  // Queues a committed transaction, which mounts on the main thread in the
  // order of commits.
  void executeMount(
      SurfaceId surfaceId,
      MountingTransaction&& mountingTransaction);

  void dispatchCommand(
      const ShadowView& shadowView,
      const std::string& commandName,
      const folly::dynamic& args);

  // Applies props that Animated's native driver changes, without a commit.
  // Called on the main thread, on each frame of an animation.
  void synchronouslyUpdateViewOnUIThread(
      Tag reactTag,
      const folly::dynamic& changedProps);

  // Sends an accessibility event to the view `tag`, as Android's
  // FabricUIManager does: focus gives it the keyboard focus, which assistive
  // technologies follow, if it can take it. GTK has no counterpart for the
  // others. Call on the main thread.
  void sendAccessibilityEvent(Tag tag, const std::string& eventType);

  // The components the host and the packages have, for React Native's
  // scheduler.
  ComponentRegistryFactory getComponentRegistryFactory();

  bool hasComponent(const std::string& name);

  // How to run tasks with the current React instance's scheduler, or null
  // while there is none. Call on the main thread.
  void setSchedulerTaskExecutor(
      SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept;

 private:
  // Mounts queued transactions in order. Call on the main thread.
  void mountPendingTransactions();

  void applyMount(
      SurfaceId surfaceId,
      const MountingTransaction& mountingTransaction);

  void applyMutation(const ShadowViewMutation& mutation);

  // The component views observing the surface's transactions, in the order
  // they were created. A transaction an observer commits mounts after the
  // current one, so none is deleted while they are notified.
  std::vector<MountingTransactionObserving*> transactionObservers(
      SurfaceId surfaceId) const;

  // Applies what changed from `oldShadowView`, an empty shadow view for a
  // view being inserted: first what every view has from its props and
  // layout, then the changed parts to its component view, if any.
  void updateView(
      GtkWidget* widget,
      const ShadowView& oldShadowView,
      const ShadowView& newShadowView);

  // What the view `tag` sends when it takes or loses the keyboard focus, or
  // is activated while it has it.
  ViewFocusHandlers focusHandlers(Tag tag);
  // Runs an action an assistive technology performed on the view `tag`: one
  // JavaScript handles, as its accessibilityActions list, or activate, as
  // Enter activates a focusable view.
  void performAccessibilityAction(Tag tag, const std::string& actionName);

  void runCommand(
      Tag tag,
      const std::string& commandName,
      const folly::dynamic& args);

  // Where the view `tag`'s touch and pointer events go, or null.
  SharedTouchEventEmitter touchEventEmitter(Tag tag) const;

  ComponentRegistry registry_;

  // Owned references to every view's widget, by tag. A surface's root view
  // has the surface's ID as its tag.
  std::unordered_map<Tag, GtkWidget*> views_;
  // The component views of the views that have one, by tag.
  std::unordered_map<Tag, std::shared_ptr<ComponentView>> componentViews_;
  // What each view was last updated with, by tag: its props, which direct
  // updates change, and where its events go.
  std::unordered_map<Tag, ShadowView> shadowViews_;
  // The views whose component views observe their surface's transactions
  // (MountingTransactionObserving), by surface, in the order they were
  // created.
  std::unordered_map<SurfaceId, std::vector<Tag>> transactionObservers_;
  ViewAccessibility accessibility_;

  struct PendingTransaction {
    SurfaceId surfaceId;
    MountingTransaction transaction;
  };
  // Committed transactions not mounted yet, oldest first.
  std::deque<PendingTransaction> pendingTransactions_;
  std::mutex pendingTransactionsMutex_;
  // Whether mountPendingTransactions is running. Main thread only.
  bool isMounting_{false};

  // Runs a task with the React instance's scheduler, at once. Main thread
  // only.
  SchedulerTaskExecutor schedulerTaskExecutor_;
};

} // namespace rngtk
