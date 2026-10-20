#include "mounting/GtkMountingManager.h"

#include "MainThread.h"
#include "components/BuiltInComponents.h"
#include "mounting/ViewPropsConversions.h"

#include <glog/logging.h>
#include <react/renderer/components/view/BaseViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/PropsParserContext.h>
#include <react/renderer/core/RawProps.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

namespace rngtk {

void GtkMountingManager::updateView(
    GtkWidget* widget,
    const ShadowView& oldShadowView,
    const ShadowView& newShadowView) {
  const auto mask = ComponentView::changes(oldShadowView, newShadowView);
  if (mask == ComponentView::kUpdateMaskNone) {
    return;
  }
  const bool propsChanged = (mask & ComponentView::kUpdateMaskProps) != 0;
  const bool layoutChanged =
      (mask & ComponentView::kUpdateMaskLayoutMetrics) != 0;

  auto* view = RNGTK_VIEW(widget);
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
    setViewTransform(view, resolveViewTransform(*props, layoutMetrics));
    if (propsChanged) {
      setViewPointerEvents(view, props->pointerEvents);
      setViewFocusable(view, props->focusable);
      gtk_widget_set_cursor_from_name(widget, cursorName(props->cursor));
      gtk_widget_set_opacity(widget, props->opacity);
    }
  }
  shadowViews_[newShadowView.tag] = newShadowView;

  if (auto componentView = componentViews_.find(newShadowView.tag);
      componentView != componentViews_.end()) {
    componentView->second->update(oldShadowView, newShadowView, mask);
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
      auto shadowView = strongThis->shadowViews_.find(tag);
      if (shadowView == strongThis->shadowViews_.end()) {
        return;
      }
      if (auto viewEventEmitter =
              std::dynamic_pointer_cast<const BaseViewEventEmitter>(
                  shadowView->second.eventEmitter)) {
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
      .onActivate = send([](const BaseViewEventEmitter& emitter) {
        emitter.dispatchEvent("click");
      }),
  };
}

GtkMountingManager::GtkMountingManager(
    const std::shared_ptr<const ContextContainer>& contextContainer,
    const std::vector<std::unique_ptr<Package>>& packages) {
  registerBuiltInComponents(registry_, contextContainer);
  for (const auto& package : packages) {
    package->registerComponents(registry_);
  }
}

GtkMountingManager::~GtkMountingManager() noexcept {
  // Before the views they add to.
  componentViews_.clear();
  for (auto& [tag, widget] : views_) {
    g_object_unref(widget);
  }
}

GtkWidget* GtkMountingManager::createSurfaceView(
    SurfaceId surfaceId,
    SurfaceResizeCallback onResize) {
  GtkWidget* widget = createViewWidget(surfaceId);
  views_[surfaceId] = GTK_WIDGET(g_object_ref_sink(widget));
  makeViewSurfaceRoot(RNGTK_VIEW(widget), std::move(onResize));
  return widget;
}

std::optional<TouchTarget> GtkMountingManager::findTouchTarget(
    SurfaceId surfaceId,
    Point point) const {
  auto view = views_.find(surfaceId);
  if (view == views_.end()) {
    return std::nullopt;
  }
  auto hit = hitTestView(RNGTK_VIEW(view->second), point);
  // The surface's root view is no React component, so React Native has no
  // one to deliver its events to.
  if (!hit || hit->tag == surfaceId) {
    return std::nullopt;
  }
  // The view's component may send events to a part of it, as a paragraph
  // does to the nested Text under the point; the target stays the view, as
  // on iOS.
  auto componentView = componentViews_.find(hit->tag);
  return TouchTarget{
      .tag = hit->tag,
      .point = hit->point,
      .eventEmitter = componentView != componentViews_.end()
          ? componentView->second->touchEventEmitterAtPoint(hit->point)
          : touchEventEmitter(hit->tag)};
}

SharedTouchEventEmitter GtkMountingManager::touchEventEmitter(Tag tag) const {
  auto shadowView = shadowViews_.find(tag);
  if (shadowView == shadowViews_.end()) {
    return nullptr;
  }
  return std::dynamic_pointer_cast<const TouchEventEmitter>(
      shadowView->second.eventEmitter);
}

bool GtkMountingManager::isViewInside(Tag tag, Tag ancestor) const {
  auto view = views_.find(tag);
  auto ancestorView = views_.find(ancestor);
  if (view == views_.end() || ancestorView == views_.end()) {
    return false;
  }
  return view->second == ancestorView->second ||
      gtk_widget_is_ancestor(view->second, ancestorView->second);
}

void GtkMountingManager::executeMount(
    SurfaceId surfaceId,
    MountingTransaction&& mountingTransaction) {
  // Called on the JavaScript thread, or on the main thread for synchronous
  // commits such as a surface's new size. Either way, transactions must
  // mount in the order they were committed, so they all go through one
  // queue.
  {
    std::scoped_lock lock(pendingTransactionsMutex_);
    pendingTransactions_.push_back(
        PendingTransaction{surfaceId, std::move(mountingTransaction)});
  }
  runOnMainThread([weakThis = weak_from_this()] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->mountPendingTransactions();
    }
  });
}

void GtkMountingManager::mountPendingTransactions() {
  // Mounting can commit synchronously, and so queue a transaction while this
  // loop runs. The loop mounts it after the current one.
  if (isMounting_) {
    return;
  }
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
    applyMount(next->surfaceId, next->transaction);
  }
  isMounting_ = false;
}

void GtkMountingManager::applyMount(
    SurfaceId surfaceId,
    const MountingTransaction& mountingTransaction) {
  for (const auto& mutation : mountingTransaction.getMutations()) {
    applyMutation(mutation);
  }

  SchedulerTaskExecutor schedulerTaskExecutor;
  {
    std::scoped_lock lock(schedulerTaskExecutorMutex_);
    schedulerTaskExecutor = schedulerTaskExecutor_;
  }
  if (schedulerTaskExecutor) {
    schedulerTaskExecutor([surfaceId](Scheduler& scheduler) {
      scheduler.reportMount(surfaceId);
    });
  }
}

void GtkMountingManager::applyMutation(const ShadowViewMutation& mutation) {
  const auto find = [this](Tag tag) -> GtkWidget* {
    auto it = views_.find(tag);
    if (it == views_.end()) {
      LOG(ERROR) << "No view with tag " << tag;
      return nullptr;
    }
    return it->second;
  };

  // As iOS's mounting manager does: a view gets its props, state and layout
  // when it is inserted, and only what changed when it is updated.
  switch (mutation.type) {
    case ShadowViewMutation::Create: {
      const auto& shadowView = mutation.newChildShadowView;
      GtkWidget* widget = createViewWidget(shadowView.tag);
      views_[shadowView.tag] = GTK_WIDGET(g_object_ref_sink(widget));
      setViewFocusHandlers(RNGTK_VIEW(widget), focusHandlers(shadowView.tag));
      if (auto componentView = registry_.createView(
              shadowView.componentName, RNGTK_VIEW(widget))) {
        componentViews_[shadowView.tag] = std::move(componentView);
      }
      break;
    }
    case ShadowViewMutation::Delete: {
      const auto tag = mutation.oldChildShadowView.tag;
      // Before the view it adds to.
      componentViews_.erase(tag);
      if (auto it = views_.find(tag); it != views_.end()) {
        g_object_unref(it->second);
        views_.erase(it);
      }
      shadowViews_.erase(tag);
      break;
    }
    case ShadowViewMutation::Insert: {
      GtkWidget* parent = find(mutation.parentTag);
      GtkWidget* child = find(mutation.newChildShadowView.tag);
      if (parent == nullptr || child == nullptr) {
        break;
      }
      updateView(child, ShadowView{}, mutation.newChildShadowView);
      if (auto componentView = componentViews_.find(mutation.parentTag);
          componentView != componentViews_.end()) {
        componentView->second->mountChild(RNGTK_VIEW(child), mutation.index);
      } else {
        insertViewChild(RNGTK_VIEW(parent), child, mutation.index);
      }
      break;
    }
    case ShadowViewMutation::Remove: {
      GtkWidget* child = find(mutation.oldChildShadowView.tag);
      if (child == nullptr) {
        break;
      }
      if (auto componentView = componentViews_.find(mutation.parentTag);
          componentView != componentViews_.end()) {
        componentView->second->unmountChild(RNGTK_VIEW(child), mutation.index);
      } else {
        removeViewChild(child);
      }
      break;
    }
    case ShadowViewMutation::Update: {
      if (GtkWidget* widget = find(mutation.newChildShadowView.tag)) {
        updateView(
            widget, mutation.oldChildShadowView, mutation.newChildShadowView);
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
          strongThis->runCommand(tag, commandName, args);
        }
      });
}

void GtkMountingManager::synchronouslyUpdateViewOnUIThread(
    Tag reactTag,
    const folly::dynamic& changedProps) {
  auto view = views_.find(reactTag);
  auto shadowView = shadowViews_.find(reactTag);
  if (view == views_.end() || shadowView == shadowViews_.end()) {
    return;
  }
  SchedulerTaskExecutor schedulerTaskExecutor;
  {
    std::scoped_lock lock(schedulerTaskExecutorMutex_);
    schedulerTaskExecutor = schedulerTaskExecutor_;
  }
  if (!schedulerTaskExecutor) {
    return;
  }

  // The view's props with the changed ones, parsed by its component's
  // descriptor, as iOS does. React Native runs the task at once, on this
  // thread, unless it is reloading the app.
  // A copy, as updateView replaces the one it holds.
  const ShadowView oldShadowView = shadowView->second;
  ShadowView updatedShadowView = oldShadowView;
  bool updated = false;
  schedulerTaskExecutor([&](Scheduler& scheduler) {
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
    updateView(view->second, oldShadowView, updatedShadowView);
  }
}

void GtkMountingManager::runCommand(
    Tag tag,
    const std::string& commandName,
    const folly::dynamic& args) {
  if (auto componentView = componentViews_.find(tag);
      componentView != componentViews_.end()) {
    componentView->second->runCommand(commandName, args);
  } else {
    LOG(WARNING) << "Unsupported command " << commandName << " on view " << tag;
  }
}

ComponentRegistryFactory GtkMountingManager::getComponentRegistryFactory() {
  return registry_.componentRegistryFactory();
}

bool GtkMountingManager::hasComponent(const std::string& name) {
  return registry_.hasComponent(name);
}

void GtkMountingManager::setSchedulerTaskExecutor(
    SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept {
  // Called on the thread that creates or destroys the React instance, which
  // is a reload thread when Metro reloads the app.
  std::scoped_lock lock(schedulerTaskExecutorMutex_);
  schedulerTaskExecutor_ = std::move(schedulerTaskExecutor);
}

} // namespace rngtk
