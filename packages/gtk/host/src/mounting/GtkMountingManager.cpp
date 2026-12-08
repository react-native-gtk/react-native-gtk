#include "mounting/GtkMountingManager.h"

#include "mounting/ViewPropsConversions.h"
#include "runtime/MainThread.h"

#include <glog/logging.h>
#include <react/renderer/components/view/BaseViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/PropsParserContext.h>
#include <react/renderer/core/RawProps.h>
#include <react/renderer/scheduler/Scheduler.h>

#include <algorithm>

#include <rngtk/ThemeColors.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// The parts that differ between two shadow views of a view. Against an empty
// shadow view, as for a view being mounted, every part does.
ComponentView::UpdateMask changes(
    const ShadowView& oldShadowView,
    const ShadowView& newShadowView) {
  ComponentView::UpdateMask mask = ComponentView::kUpdateMaskNone;
  if (newShadowView.props != oldShadowView.props) {
    mask |= ComponentView::kUpdateMaskProps;
  }
  if (newShadowView.eventEmitter != oldShadowView.eventEmitter) {
    mask |= ComponentView::kUpdateMaskEventEmitter;
  }
  if (newShadowView.state != oldShadowView.state) {
    mask |= ComponentView::kUpdateMaskState;
  }
  if (newShadowView.layoutMetrics != oldShadowView.layoutMetrics) {
    mask |= ComponentView::kUpdateMaskLayoutMetrics;
  }
  return mask;
}

} // namespace

void GtkMountingManager::updateView(
    ComponentViewDescriptor& descriptor,
    const ShadowView& oldShadowView,
    const ShadowView& newShadowView) {
  const auto mask = changes(oldShadowView, newShadowView);
  if (mask == ComponentView::kUpdateMaskNone) {
    return;
  }
  const bool propsChanged = (mask & ComponentView::kUpdateMaskProps) != 0;
  const bool layoutChanged =
      (mask & ComponentView::kUpdateMaskLayoutMetrics) != 0;

  auto* view = descriptor.view.get();
  auto* widget = GTK_WIDGET(view);
  const auto& layoutMetrics = newShadowView.layoutMetrics;
  if (layoutChanged) {
    setViewFrame(view, layoutMetrics.frame);
  }
  // Every host component's props derive from ViewProps.
  if (const auto* props =
          dynamic_cast<const ViewProps*>(newShadowView.props.get());
      props != nullptr && (propsChanged || layoutChanged)) {
    // Both depend on the layout: the borders resolve against its direction
    // and size, and the transform against its size.
    setViewStyle(view, resolveViewStyle(*props, layoutMetrics));
    setViewTransform(
        view,
        descriptor.componentView &&
                descriptor.componentView->showsTransformItself(*props)
            ? nullptr
            : resolveViewTransform(*props, layoutMetrics));
    if (propsChanged) {
      setViewPointerEvents(view, props->pointerEvents);
      // A disabled one doesn't, as an insensitive GtkButton takes none.
      setViewHandlesClicks(
          view,
          props->events[ViewEvents::Offset::Click] &&
              !(props->accessibilityState &&
                props->accessibilityState->disabled));
      setViewHitSlop(view, props->hitSlop);
      gtk_widget_set_cursor_from_name(widget, cursorName(props->cursor));
      gtk_widget_set_opacity(widget, props->opacity);
    }
  }
  descriptor.shadowView = newShadowView;

  if (descriptor.componentView) {
    descriptor.componentView->update(oldShadowView, newShadowView, mask);
  }

  // After the component view, which may change what describes the view, and
  // what its content says.
  if (const auto* props =
          dynamic_cast<const ViewProps*>(newShadowView.props.get());
      props != nullptr &&
      (mask &
       (ComponentView::kUpdateMaskProps | ComponentView::kUpdateMaskState)) !=
          0) {
    // A GTK widget that describes the view, such as a TextInput's editor,
    // takes the keyboard focus itself.
    const ComponentView* componentView = componentViewOf(view);
    setViewFocusable(
        view,
        componentView != nullptr ? componentView->takesKeyboardFocus() ||
                (props->focusable &&
                 componentView->accessibilityElement() == GTK_ACCESSIBLE(view))
                                 : props->focusable);
    // On what describes the view, such as a Button's GtkButton, as GTK names
    // the widget it is on from it when nothing else does.
    gtk_widget_set_tooltip_text(
        GTK_WIDGET(
            componentView != nullptr ? componentView->accessibilityElement()
                                     : GTK_ACCESSIBLE(view)),
        props->tooltip.empty() ? nullptr : props->tooltip.c_str());
    accessibility_.updateView(
        view,
        *props,
        dynamic_cast<const ViewProps*>(oldShadowView.props.get()));
  }
}

void GtkMountingManager::performAccessibilityAction(
    Tag tag,
    const std::string& actionName) {
  const auto* descriptor = registry_.find(tag);
  if (descriptor == nullptr || !descriptor->shadowView.props) {
    return;
  }
  const auto& shadowView = descriptor->shadowView;
  const auto* props = dynamic_cast<const ViewProps*>(shadowView.props.get());
  const bool handledByJavaScript = props != nullptr &&
      std::ranges::any_of(props->accessibilityActions,
                          [&actionName](const AccessibilityAction& action) {
                            return action.name == actionName;
                          });
  if (handledByJavaScript) {
    if (auto viewEventEmitter =
            std::dynamic_pointer_cast<const BaseViewEventEmitter>(
                shadowView.eventEmitter)) {
      viewEventEmitter->onAccessibilityAction(actionName);
    }
  } else if (actionName == "activate") {
    gtk_widget_activate(GTK_WIDGET(descriptor->view.get()));
  }
}

ViewFocusHandlers GtkMountingManager::focusHandlers(Tag tag) {
  // Sends the view's event, if it still has an event emitter.
  const auto send = [weakThis = weak_from_this(),
                     tag](void (*dispatch)(const BaseViewEventEmitter&)) {
    return [weakThis, tag, dispatch] {
      auto strongThis = weakThis.lock();
      if (!strongThis) {
        return;
      }
      const auto* descriptor = strongThis->registry_.find(tag);
      if (descriptor == nullptr) {
        return;
      }
      if (auto viewEventEmitter =
              std::dynamic_pointer_cast<const BaseViewEventEmitter>(
                  descriptor->shadowView.eventEmitter)) {
        dispatch(*viewEventEmitter);
      }
    };
  };
  return ViewFocusHandlers{
      .onFocus =
          send([](const BaseViewEventEmitter& emitter) { emitter.onFocus(); }),
      .onBlur =
          send([](const BaseViewEventEmitter& emitter) { emitter.onBlur(); }),
      // A click with no pointer, as Android sends when a focused view is
      // activated, which Pressable turns into onPress.
      .onActivate =
          [weakThis = weak_from_this(), tag] {
            auto strongThis = weakThis.lock();
            const auto* descriptor =
                strongThis ? strongThis->registry_.find(tag) : nullptr;
            if (descriptor == nullptr) {
              return;
            }
            // Its component may activate a part of it, as a paragraph does
            // the nested Text the keyboard is on.
            auto eventEmitter = descriptor->componentView
                ? descriptor->componentView->activationEventEmitter()
                : descriptor->shadowView.eventEmitter;
            if (eventEmitter) {
              eventEmitter->dispatchEvent("click");
            }
          },
      // W3C's KeyboardEvent, as Android sends it (KeyEvent.kt), which
      // bubbles from the view as onKeyDown and onKeyUp.
      .onKey =
          [weakThis = weak_from_this(), tag](
              bool pressed, const KeyEvent& event) {
            auto strongThis = weakThis.lock();
            const auto* descriptor =
                strongThis ? strongThis->registry_.find(tag) : nullptr;
            if (descriptor == nullptr || !descriptor->shadowView.eventEmitter) {
              return;
            }
            descriptor->shadowView.eventEmitter->dispatchEvent(
                pressed ? "keyDown" : "keyUp",
                folly::dynamic::object("key", event.key)("code", event.code)(
                    "altKey", event.altKey)("ctrlKey", event.ctrlKey)(
                    "metaKey", event.metaKey)("shiftKey", event.shiftKey)(
                    "repeat", event.repeat),
                RawEvent::Category::Discrete);
          },
  };
}

GtkMountingManager::GtkMountingManager(
    const std::shared_ptr<const ContextContainer>& contextContainer,
    const std::vector<std::unique_ptr<Package>>& packages)
    : componentViewFactory_(contextContainer),
      // The views' actions go before the manager does.
      accessibility_([this](Tag tag, const std::string& actionName) {
        performAccessibilityAction(tag, actionName);
      }) {
  for (const auto& package : packages) {
    package->registerComponents(componentViewFactory_);
  }
  startThemeColors([this] { applyThemeColors(); });
}

void GtkMountingManager::applyThemeColors() {
  registry_.forEach([](ComponentViewDescriptor& descriptor) {
    const auto& shadowView = descriptor.shadowView;
    if (const auto* props =
            dynamic_cast<const ViewProps*>(shadowView.props.get())) {
      setViewStyle(
          descriptor.view.get(),
          resolveViewStyle(*props, shadowView.layoutMetrics));
    }
    if (descriptor.componentView) {
      descriptor.componentView->themeColorsChanged();
    }
  });
}

GtkMountingManager::~GtkMountingManager() noexcept {
  g_clear_handle_id(&mountReportSource_, g_source_remove);
  // Before the views they add to, which the registry then lets go.
  accessibility_.clear();
}

GtkWidget* GtkMountingManager::createSurfaceView(
    SurfaceId surfaceId,
    SurfaceResizeCallback onResize) {
  auto* view =
      registry_.add(surfaceId, surfaceId, createViewWidget(surfaceId), nullptr)
          .view.get();
  makeViewSurfaceRoot(view, std::move(onResize));
  setViewSizedByGtkCommit(
      view,
      [weakThis = weak_from_this(),
       surfaceId](std::vector<SizedByGtkUpdate>&& updates) {
        if (auto self = weakThis.lock()) {
          self->commitSizedByGtk(surfaceId, std::move(updates));
        }
      });
  setSurfaceTouchTargets(
      view,
      [weakThis = weak_from_this()](
          RngtkView* from, Point point) -> std::optional<TouchTarget> {
        if (auto self = weakThis.lock()) {
          return self->findTouchTarget(from, point);
        }
        return std::nullopt;
      },
      [weakThis = weak_from_this()](Tag tag, Tag ancestor) {
        auto self = weakThis.lock();
        return self && self->isViewInside(tag, ancestor);
      });
  return GTK_WIDGET(view);
}

void GtkMountingManager::removeSurfaceView(
    SurfaceId surfaceId,
    std::function<void()> onRemoved) {
  {
    std::scoped_lock lock(pendingTransactionsMutex_);
    pendingTransactions_.push_back(
        PendingTransaction{
            .surfaceId = surfaceId,
            .mountingCoordinator = nullptr,
            .onRemoved = std::move(onRemoved)});
  }
  runOnMainThread([weakThis = weak_from_this()] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->mountPendingTransactions();
    }
  });
}

void GtkMountingManager::commitSizedByGtk(
    SurfaceId surfaceId,
    std::vector<SizedByGtkUpdate>&& updates) {
  if (!schedulerTaskExecutor_) {
    return;
  }
  // As UIManager::updateState commits one view's state, each in the same
  // commit, which mounts as any does.
  schedulerTaskExecutor_([&](Scheduler& scheduler) {
    scheduler.getUIManager()->getShadowTreeRegistry().visit(
        surfaceId, [&](const ShadowTree& shadowTree) {
          shadowTree.commit(
              [&](const RootShadowNode& oldRootShadowNode)
                  -> RootShadowNode::Unshared {
                std::shared_ptr<ShadowNode> root;
                for (const auto& update : updates) {
                  const ShadowNode& current = root
                      ? static_cast<const ShadowNode&>(*root)
                      : oldRootShadowNode;
                  auto newRoot = current.cloneTree(
                      *update.family, [&](const ShadowNode& oldShadowNode) {
                        auto data = update.update(*oldShadowNode.getState());
                        if (!data) {
                          return oldShadowNode.clone({});
                        }
                        return oldShadowNode.clone(
                            {.props = ShadowNodeFragment::propsPlaceholder(),
                             .children =
                                 ShadowNodeFragment::childrenPlaceholder(),
                             .state = update.family->getComponentDescriptor()
                                          .createState(*update.family, data)});
                      });
                  // Null for a family no longer in the tree.
                  if (newRoot) {
                    root = std::move(newRoot);
                  }
                }
                return std::static_pointer_cast<RootShadowNode>(root);
              },
              {});
        });
  });
}

std::optional<TouchTarget> GtkMountingManager::findTouchTarget(
    SurfaceId surfaceId,
    Point point) const {
  const auto* root = registry_.find(surfaceId);
  if (root == nullptr) {
    return std::nullopt;
  }
  return findTouchTarget(root->view.get(), point);
}

std::optional<TouchTarget> GtkMountingManager::findTouchTarget(
    RngtkView* from,
    Point point) const {
  auto hit = hitTestView(from, point);
  const auto* descriptor = hit ? registry_.find(hit->tag) : nullptr;
  // A surface's root view, whose tag is its surface's ID, is no React
  // component, so React Native has no one to deliver its events to.
  if (descriptor == nullptr || hit->tag == descriptor->surfaceId) {
    return std::nullopt;
  }
  // The view's component may send events to a part of it, as a paragraph
  // does to the nested Text under the point; the target stays the view, as
  // on iOS.
  return TouchTarget{
      .tag = hit->tag,
      .point = hit->point,
      .eventEmitter = descriptor->componentView
          ? descriptor->componentView->touchEventEmitterAtPoint(hit->point)
          : std::dynamic_pointer_cast<const TouchEventEmitter>(
                descriptor->shadowView.eventEmitter)};
}

bool GtkMountingManager::isViewInside(Tag tag, Tag ancestor) const {
  const auto* view = registry_.find(tag);
  const auto* ancestorView = registry_.find(ancestor);
  if (view == nullptr || ancestorView == nullptr) {
    return false;
  }
  return view == ancestorView ||
      gtk_widget_is_ancestor(
             GTK_WIDGET(view->view.get()),
             GTK_WIDGET(ancestorView->view.get()));
}

void GtkMountingManager::scheduleTransaction(
    std::shared_ptr<const MountingCoordinator> mountingCoordinator) {
  // Called on the JavaScript thread, or on the main thread for synchronous
  // commits such as a surface's new size. Either way, commits go through one
  // queue, with the surface views to remove after them.
  {
    std::scoped_lock lock(pendingTransactionsMutex_);
    const auto surfaceId = mountingCoordinator->getSurfaceId();
    pendingTransactions_.push_back(
        PendingTransaction{
            .surfaceId = surfaceId,
            .mountingCoordinator = std::move(mountingCoordinator)});
  }
  commitCount_.fetch_add(1, std::memory_order_relaxed);
  runOnMainThread([weakThis = weak_from_this()] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->mountPendingTransactions();
    }
  });
}

uint64_t GtkMountingManager::commitCount() const noexcept {
  return commitCount_.load(std::memory_order_relaxed);
}

bool GtkMountingManager::hasPendingMounts() {
  std::scoped_lock lock(pendingTransactionsMutex_);
  return !pendingTransactions_.empty();
}

void GtkMountingManager::mountPendingTransactions() {
  // Mounting can commit synchronously, and so queue a transaction while this
  // loop runs. The loop mounts it after the current one.
  if (isMounting_) {
    return;
  }
#ifdef RNGTK_DEV
  // A view's new size commits once GTK has allocated the window, never while it
  // does: what changes widgets then loses what it queues.
  CHECK(!isPlacingViews()) << "A transaction mounted while GTK allocates";
#endif
  isMounting_ = true;
  while (true) {
    std::optional<PendingTransaction> next;
    {
      std::scoped_lock lock(pendingTransactionsMutex_);
      if (pendingTransactions_.empty()) {
        break;
      }
      next.emplace(std::move(pendingTransactions_.front()));
      pendingTransactions_.pop_front();
    }
    if (!next->mountingCoordinator) {
      registry_.remove(next->surfaceId);
      next->onRemoved();
      continue;
    }
    // Everything the surface committed so far, which an earlier commit's
    // pull may have taken already. One without mutations has nothing to
    // mount or report, as on Android.
    auto transaction = next->mountingCoordinator->pullTransaction();
    if (!transaction || transaction->getMutations().empty()) {
      continue;
    }
    // The colors its props were parsed with.
    readNewThemeColors();
    applyMount(next->surfaceId, *transaction);
  }
  isMounting_ = false;
}

void GtkMountingManager::applyMount(
    SurfaceId surfaceId,
    const MountingTransaction& mountingTransaction) {
  // As iOS's mounting manager does: those created in the transaction learn
  // only that it mounted, and those deleted in it only that it will.
  for (auto* observer : registry_.transactionObservers(surfaceId)) {
    observer->mountingTransactionWillMount(mountingTransaction);
  }
  for (const auto& mutation : mountingTransaction.getMutations()) {
    applyMutation(mutation);
  }
  for (auto* observer : registry_.transactionObservers(surfaceId)) {
    observer->mountingTransactionDidMount(mountingTransaction);
  }
  accessibility_.finishTransaction();

  scheduleMountReport(surfaceId);
}

void GtkMountingManager::scheduleMountReport(SurfaceId surfaceId) {
  if (std::ranges::find(surfacesToReportMount_, surfaceId) ==
      surfacesToReportMount_.end()) {
    surfacesToReportMount_.push_back(surfaceId);
  }
  if (mountReportSource_ == 0) {
    mountReportSource_ = g_idle_add_once(
        [](gpointer data) {
          static_cast<GtkMountingManager*>(data)->reportMounts();
        },
        this);
  }
}

void GtkMountingManager::reportMounts() {
  mountReportSource_ = 0;
  const auto surfaceIds = std::exchange(surfacesToReportMount_, {});
  if (schedulerTaskExecutor_) {
    schedulerTaskExecutor_([&surfaceIds](Scheduler& scheduler) {
      for (const auto surfaceId : surfaceIds) {
        scheduler.reportMount(surfaceId);
      }
    });
  }
}

void GtkMountingManager::applyMutation(const ShadowViewMutation& mutation) {
  const auto find = [this](Tag tag) -> ComponentViewDescriptor* {
    auto* descriptor = registry_.find(tag);
    if (descriptor == nullptr) {
      LOG(ERROR) << "No view with tag " << tag;
    }
    return descriptor;
  };

  // As iOS's mounting manager does: a view gets its props, state and layout
  // when it is inserted, and only what changed when it is updated.
  switch (mutation.type) {
    case ShadowViewMutation::Create: {
      const auto& shadowView = mutation.newChildShadowView;
      GType type = componentViewFactory_.viewType(shadowView.componentName);
      if (const auto* props =
              dynamic_cast<const ViewProps*>(shadowView.props.get())) {
        type = accessibleViewType(type, *props);
      }
      GtkWidget* widget = createViewWidget(shadowView.tag, type);
      setViewFocusHandlers(RNGTK_VIEW(widget), focusHandlers(shadowView.tag));
      registry_.add(
          shadowView.tag,
          shadowView.surfaceId,
          widget,
          componentViewFactory_.createView(
              shadowView.componentName, RNGTK_VIEW(widget)));
      break;
    }
    case ShadowViewMutation::Delete: {
      const auto tag = mutation.oldChildShadowView.tag;
      // Before the view they add to.
      accessibility_.removeView(tag);
      registry_.remove(tag);
      break;
    }
    case ShadowViewMutation::Insert: {
      auto* parent = find(mutation.parentTag);
      auto* child = find(mutation.newChildShadowView.tag);
      if (parent == nullptr || child == nullptr) {
        break;
      }
      updateView(*child, ShadowView{}, mutation.newChildShadowView);
      setViewReactParent(child->view.get(), parent->view.get());
      if (parent->componentView) {
        parent->componentView->mountChild(child->view.get(), mutation.index);
      } else {
        insertViewChild(
            parent->view.get(), GTK_WIDGET(child->view.get()), mutation.index);
      }
      // Whatever GTK widget holds it showed it as it mapped it.
      updateViewAccessibilityHidden(child->view.get());
      accessibility_.contentChanged(GTK_WIDGET(child->view.get()));
      break;
    }
    case ShadowViewMutation::Remove: {
      auto* child = find(mutation.oldChildShadowView.tag);
      if (child == nullptr) {
        break;
      }
      auto* parent = find(mutation.parentTag);
      if (parent != nullptr && parent->componentView) {
        parent->componentView->unmountChild(child->view.get(), mutation.index);
        resetViewAlignment(child->view.get());
      } else {
        removeViewChild(GTK_WIDGET(child->view.get()));
      }
      setViewReactParent(child->view.get(), nullptr);
      if (parent != nullptr) {
        accessibility_.contentChanged(GTK_WIDGET(parent->view.get()));
      }
      break;
    }
    case ShadowViewMutation::Update: {
      if (auto* descriptor = find(mutation.newChildShadowView.tag)) {
        updateView(
            *descriptor,
            mutation.oldChildShadowView,
            mutation.newChildShadowView);
      }
      break;
    }
  }
}

void GtkMountingManager::dispatchCommand(
    const ShadowView& shadowView,
    const std::string& commandName,
    const folly::dynamic& args) {
  // Called on the JavaScript thread.
  runOnMainThread(
      [weakThis = weak_from_this(), tag = shadowView.tag, commandName, args] {
        if (auto strongThis = weakThis.lock()) {
          strongThis->handleCommand(tag, commandName, args);
        }
      });
}

void GtkMountingManager::synchronouslyUpdateViewOnUIThread(
    Tag reactTag,
    const folly::dynamic& changedProps) {
  auto* descriptor = registry_.find(reactTag);
  if (descriptor == nullptr || !descriptor->shadowView.props ||
      !schedulerTaskExecutor_) {
    return;
  }

  // The view's props with the changed ones, parsed by its component's
  // descriptor, as iOS does. The task runs at once, on this thread.
  // A copy, as updateView replaces the one it holds.
  const ShadowView oldShadowView = descriptor->shadowView;
  ShadowView updatedShadowView = oldShadowView;
  bool updated = false;
  schedulerTaskExecutor_([&](Scheduler& scheduler) {
    const auto* componentDescriptor =
        scheduler.findComponentDescriptorByHandle_DO_NOT_USE_THIS_IS_BROKEN(
            updatedShadowView.componentHandle);
    if (componentDescriptor == nullptr) {
      return;
    }
    PropsParserContext propsParserContext{
        updatedShadowView.surfaceId, *scheduler.getContextContainer()};
    updatedShadowView.props = componentDescriptor->cloneProps(
        propsParserContext, updatedShadowView.props, RawProps(changedProps));
    updated = true;
  });
  if (updated) {
    readNewThemeColors();
    updateView(*descriptor, oldShadowView, updatedShadowView);
    accessibility_.finishTransaction();
  }
}

void GtkMountingManager::handleCommand(
    Tag tag,
    const std::string& commandName,
    const folly::dynamic& args) {
  const auto* descriptor = registry_.find(tag);
  if (descriptor != nullptr && descriptor->componentView) {
    descriptor->componentView->handleCommand(commandName, args);
  } else if (descriptor != nullptr && commandName == "focus") {
    // Every view's, as ref.focus() and ref.blur() send them.
    gtk_widget_grab_focus(GTK_WIDGET(descriptor->view.get()));
  } else if (descriptor != nullptr && commandName == "blur") {
    blurView(descriptor->view.get());
  } else {
    LOG(WARNING) << "Unsupported command " << commandName << " on view " << tag;
  }
}

void GtkMountingManager::sendAccessibilityEvent(
    Tag tag,
    const std::string& eventType) {
  const auto* descriptor = registry_.find(tag);
  if (eventType != "focus" || descriptor == nullptr) {
    return;
  }
  // What describes the view, such as a TextInput's editor, has the focus.
  GtkWidget* widget = GTK_WIDGET(descriptor->view.get());
  if (descriptor->componentView) {
    if (GtkAccessible* element =
            descriptor->componentView->accessibilityElement();
        GTK_IS_WIDGET(element)) {
      widget = GTK_WIDGET(element);
    }
  }
  if (!focusForAccessibility(widget)) {
    LOG(WARNING) << "View " << tag << " cannot take the focus";
  }
}

ComponentRegistryFactory GtkMountingManager::getComponentRegistryFactory() {
  return componentViewFactory_.componentRegistryFactory();
}

bool GtkMountingManager::hasComponent(const std::string& name) {
  return componentViewFactory_.hasComponent(name);
}

void GtkMountingManager::setSchedulerTaskExecutor(
    SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept {
  // Called on the main thread, as ReactHost creates and destroys the React
  // instance there.
  schedulerTaskExecutor_ = std::move(schedulerTaskExecutor);
}

} // namespace rngtk
