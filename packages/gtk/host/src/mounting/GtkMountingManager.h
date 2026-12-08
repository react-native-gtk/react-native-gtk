#pragma once

#include "input/SurfaceTouchHandler.h"
#include "mounting/ComponentViewFactory.h"
#include "mounting/ComponentViewRegistry.h"
#include "mounting/SurfaceSettling.h"
#include "mounting/ViewAccessibility.h"
#include "mounting/ViewHitTesting.h"
#include "mounting/ViewWidget.h"

#include <gtk/gtk.h>
#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/mounting/MountingCoordinator.h>
#include <react/renderer/mounting/MountingTransaction.h>
#include <react/renderer/mounting/ShadowView.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <rngtk/Package.h>

#include <atomic>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <unordered_map>
#include <vector>

namespace rngtk {

// Applies React Native's mounting transactions to GTK widgets: one view per
// shadow view, created, moved, updated and destroyed as each transaction
// says, with the component view its component registers, if any. React
// Native calls it on its JavaScript thread, through each instance's
// GtkSchedulerDelegate; widgets are only touched on the GTK main thread.
class GtkMountingManager
    : public std::enable_shared_from_this<GtkMountingManager> {
 public:
  // Where the host's context container holds it, as a
  // std::weak_ptr<GtkMountingManager>, as it holds the container.
  static constexpr char kContextContainerKey[] = "RNGtkMountingManager";

  using SurfaceResizeCallback = std::function<void(int width, int height)>;
  // Runs a task with the React instance's scheduler.
  using SchedulerTask =
      std::function<void(facebook::react::Scheduler& scheduler)>;
  using SchedulerTaskExecutor = std::function<void(SchedulerTask&& task)>;

  // `contextContainer` is the host's, for the component views. Knows the
  // components of `packages`, in their order: the host's own first
  // (CorePackage).
  GtkMountingManager(
      const std::shared_ptr<const facebook::react::ContextContainer>&
          contextContainer,
      const std::vector<std::unique_ptr<Package>>& packages);
  ~GtkMountingManager() noexcept;
  GtkMountingManager(const GtkMountingManager&) = delete;
  GtkMountingManager& operator=(const GtkMountingManager&) = delete;

  // Creates the widget that shows a surface. It takes its size from where
  // the caller puts it, and reports it through `onResize`, if set. Call on
  // the main thread.
  GtkWidget* createSurfaceView(
      facebook::react::SurfaceId surfaceId,
      SurfaceResizeCallback onResize);
  // Lets the widget of a stopped surface go, once the transactions committed
  // before, such as the one that stopping it committed, which removes its
  // views, have mounted, then calls `onRemoved`. Call on the main thread.
  void removeSurfaceView(
      facebook::react::SurfaceId surfaceId,
      std::function<void()> onRemoved);

  // Finds the view that a touch or the pointer at `point`, in the surface's
  // coordinates, goes to. Call on the main thread.
  std::optional<TouchTarget> findTouchTarget(
      facebook::react::SurfaceId surfaceId,
      facebook::react::Point point) const;
  // From the views in `from`, at `point` in its coordinates.
  std::optional<TouchTarget> findTouchTarget(
      RngtkView* from,
      facebook::react::Point point) const;

  // Whether the view `tag` is `ancestor` or inside it. Call on the main
  // thread.
  bool isViewInside(facebook::react::Tag tag, facebook::react::Tag ancestor)
      const;

  // Queues a surface's commit, whose transaction the main thread pulls from
  // `mountingCoordinator` as it mounts it, as iOS's mounting manager does:
  // pulled on one thread, transactions mount in the order of commits,
  // whichever thread committed them. Any thread.
  void scheduleTransaction(
      std::shared_ptr<const facebook::react::MountingCoordinator>
          mountingCoordinator);

  // How many transactions have been committed so far, mounted or not. Any
  // thread.
  uint64_t commitCount() const noexcept;
  // Whether committed transactions wait to mount. Any thread.
  bool hasPendingMounts();

  void dispatchCommand(
      const facebook::react::ShadowView& shadowView,
      const std::string& commandName,
      const folly::dynamic& args);

  // Applies props that Animated's native driver changes, without a commit.
  // Called on the main thread, on each frame of an animation.
  void synchronouslyUpdateViewOnUIThread(
      facebook::react::Tag reactTag,
      const folly::dynamic& changedProps);

  // Sends an accessibility event to the view `tag`, as Android's
  // FabricUIManager does: focus gives it the keyboard focus, which assistive
  // technologies follow, if it can take it. GTK has no counterpart for the
  // others. Call on the main thread.
  void sendAccessibilityEvent(
      facebook::react::Tag tag,
      const std::string& eventType);

  // The components the host and the packages have, for React Native's
  // scheduler.
  facebook::react::ComponentRegistryFactory getComponentRegistryFactory();

  bool hasComponent(const std::string& name);

  // How to run tasks with the current React instance's scheduler, or null
  // while there is none. Call on the main thread.
  void setSchedulerTaskExecutor(
      SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept;

 private:
  // Commits what GTK says of the sizes of a surface's views, in one commit.
  void commitSizedByGtk(
      facebook::react::SurfaceId surfaceId,
      std::vector<SizedByGtkUpdate>&& updates);

  // Mounts queued transactions in order. Call on the main thread.
  void mountPendingTransactions();

  void applyMount(
      facebook::react::SurfaceId surfaceId,
      const facebook::react::MountingTransaction& mountingTransaction);

  // Reports that the surface mounted to React Native's mount hooks, such as
  // IntersectionObserver's and event timing's, after the mount rather than
  // in it, as Android and iOS do: in an idle, which never runs ahead of a
  // frame GTK is due to paint, and for each surface once, however many
  // transactions it mounted.
  void scheduleMountReport(facebook::react::SurfaceId surfaceId);
  void reportMounts();

  void applyMutation(const facebook::react::ShadowViewMutation& mutation);

  // Shows the theme's new colors in every view.
  void applyThemeColors();

  // Applies what changed from `oldShadowView`, an empty shadow view for a
  // view being inserted: first what every view has from its props and
  // layout, then the changed parts to its component view, if any.
  void updateView(
      ComponentViewDescriptor& descriptor,
      const facebook::react::ShadowView& oldShadowView,
      const facebook::react::ShadowView& newShadowView);

  // What the view `tag` sends when it takes or loses the keyboard focus, or
  // is activated while it has it.
  ViewFocusHandlers focusHandlers(facebook::react::Tag tag);
  // Runs an action an assistive technology performed on the view `tag`: one
  // JavaScript handles, as its accessibilityActions list, or activate, as
  // Enter activates a focusable view.
  void performAccessibilityAction(
      facebook::react::Tag tag,
      const std::string& actionName);

  void handleCommand(
      facebook::react::Tag tag,
      const std::string& commandName,
      const folly::dynamic& args);

  ComponentViewFactory componentViewFactory_;

  ComponentViewRegistry registry_;
  ViewAccessibility accessibility_;

  struct PendingTransaction {
    facebook::react::SurfaceId surfaceId;
    // What to pull the surface's transaction from, or null for a surface
    // view to remove, which calls `onRemoved`.
    std::shared_ptr<const facebook::react::MountingCoordinator>
        mountingCoordinator;
    std::function<void()> onRemoved;
  };
  // Commits not mounted yet, oldest first, and the surface views to remove
  // after them.
  std::deque<PendingTransaction> pendingTransactions_;
  std::mutex pendingTransactionsMutex_;
  std::atomic<uint64_t> commitCount_{0};
  // Whether mountPendingTransactions is running. Main thread only.
  bool isMounting_{false};
  // The surfaces that mounted since their mounts were last reported, and the
  // idle source that reports them. Main thread only.
  std::vector<facebook::react::SurfaceId> surfacesToReportMount_;
  guint mountReportSource_{0};

  // Runs a task with the React instance's scheduler, at once. Main thread
  // only.
  SchedulerTaskExecutor schedulerTaskExecutor_;
};

} // namespace rngtk
