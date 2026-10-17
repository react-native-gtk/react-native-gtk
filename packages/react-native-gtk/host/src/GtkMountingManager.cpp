#include "GtkMountingManager.h"

#include "MainThread.h"
#include "ViewWidget.h"

#include <glog/logging.h>
#include <react/renderer/components/text/ParagraphState.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/ConcreteState.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <string_view>

namespace rngtk {

namespace {

GdkRGBA toGdkRGBA(const SharedColor& color, GdkRGBA undefinedColor) {
  if (!color) {
    return undefinedColor;
  }
  const auto components = colorComponentsFromColor(color);
  return GdkRGBA{
      .red = components.red,
      .green = components.green,
      .blue = components.blue,
      .alpha = components.alpha};
}

ViewStyle resolveViewStyle(const ViewProps& props, const LayoutMetrics& layout) {
  constexpr GdkRGBA kTransparent{};
  // React Native's default border color.
  constexpr GdkRGBA kBlack{.red = 0, .green = 0, .blue = 0, .alpha = 1};

  const auto border = props.resolveBorderMetrics(layout);
  const auto radius = [](const CornerRadii& radii) {
    return graphene_size_t{.width = radii.horizontal, .height = radii.vertical};
  };
  const auto& widths = border.borderWidths;
  const auto& colors = border.borderColors;
  const auto& radii = border.borderRadii;

  return ViewStyle{
      .backgroundColor = toGdkRGBA(props.backgroundColor, kTransparent),
      .cornerRadii =
          {radius(radii.topLeft),
           radius(radii.topRight),
           radius(radii.bottomRight),
           radius(radii.bottomLeft)},
      .borderWidths =
          {static_cast<float>(widths.top),
           static_cast<float>(widths.right),
           static_cast<float>(widths.bottom),
           static_cast<float>(widths.left)},
      .borderColors =
          {toGdkRGBA(colors.top, kBlack),
           toGdkRGBA(colors.right, kBlack),
           toGdkRGBA(colors.bottom, kBlack),
           toGdkRGBA(colors.left, kBlack)},
      .clipsChildren = props.getClipsContentToBounds(),
  };
}

// Lays out a paragraph's text with the text layout manager that measured it,
// so it is drawn exactly as it was measured.
void updateParagraphText(RngtkView* view, const ShadowView& shadowView) {
  auto state = std::dynamic_pointer_cast<const ConcreteState<ParagraphState>>(
      shadowView.state);
  if (!state) {
    return;
  }
  const auto& data = state->getData();
  auto textLayoutManager = data.layoutManager.lock();
  if (!textLayoutManager) {
    return;
  }

  // Text goes inside the paragraph's padding and border.
  const auto& layout = shadowView.layoutMetrics;
  const auto& insets = layout.contentInsets;
  graphene_rect_t contentBox;
  graphene_rect_init(
      &contentBox,
      static_cast<float>(insets.left),
      static_cast<float>(insets.top),
      static_cast<float>(layout.frame.size.width - insets.left - insets.right),
      static_cast<float>(
          layout.frame.size.height - insets.top - insets.bottom));

  const auto& paragraphAttributes = data.paragraphAttributes;
  // numberOfLines without an ellipsis cuts the text at the paragraph's
  // bottom, which Pango cannot do by itself.
  std::optional<graphene_rect_t> clip;
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode == EllipsizeMode::Clip) {
    clip = contentBox;
  }

  setViewText(
      view,
      textLayoutManager
          ->createLayout(
              data.attributedString,
              paragraphAttributes,
              contentBox.size.width)
          .release(),
      contentBox.origin,
      clip);
}

bool isScrollView(const ShadowView& shadowView) {
  return std::string_view{shadowView.componentName} == "ScrollView";
}

// React Native sends onScroll at most once per this time, at most once a
// frame by default, as on iOS.
HighResDuration scrollEventThrottle(const ScrollViewProps& props) {
  constexpr Float kFrameMs = 1000.0F / 60;
  return props.scrollEventThrottle <= kFrameMs
      ? HighResDuration::zero()
      : HighResDuration::fromDOMHighResTimeStamp(props.scrollEventThrottle);
}

} // namespace

void GtkMountingManager::updateView(
    GtkWidget* widget,
    const ShadowView& shadowView) {
  auto* view = RNGTK_VIEW(widget);
  setViewFrame(view, shadowView.layoutMetrics.frame);
  // Every host component's props derive from ViewProps.
  if (const auto* props =
          dynamic_cast<const ViewProps*>(shadowView.props.get())) {
    setViewStyle(view, resolveViewStyle(*props, shadowView.layoutMetrics));
    setViewPointerEvents(view, props->pointerEvents);
    setViewCursor(view, props->cursor);
    gtk_widget_set_opacity(widget, props->opacity);
    viewEvents_[shadowView.tag] = props->events;
  }
  eventEmitters_[shadowView.tag] =
      std::dynamic_pointer_cast<const TouchEventEmitter>(
          shadowView.eventEmitter);

  if (std::string_view{shadowView.componentName} == "Paragraph") {
    updateParagraphText(view, shadowView);
  }

  if (auto textInput = textInputs_.find(shadowView.tag);
      textInput != textInputs_.end()) {
    textInput->second->update(shadowView);
  }

  if (isScrollView(shadowView)) {
    const auto& props =
        static_cast<const ScrollViewProps&>(*shadowView.props);
    setViewScrollOptions(
        view,
        ScrollOptions{
            .horizontal = props.horizontal,
            .showsHorizontalIndicator = props.showsHorizontalScrollIndicator,
            .showsVerticalIndicator = props.showsVerticalScrollIndicator});
    auto& info = scrollViews_[shadowView.tag];
    info.state =
        std::dynamic_pointer_cast<const ScrollViewShadowNode::ConcreteState>(
            shadowView.state);
    info.eventEmitter = std::dynamic_pointer_cast<const ScrollViewEventEmitter>(
        shadowView.eventEmitter);
    info.scrollEventThrottle = scrollEventThrottle(props);
  }
}

void GtkMountingManager::onScroll(Tag tag, const ScrollMetrics& metrics) {
  auto it = scrollViews_.find(tag);
  if (it == scrollViews_.end()) {
    return;
  }
  auto& info = it->second;

  // Keeps the shadow tree's offset current, as iOS does, for layout
  // measurements of the content.
  if (info.state) {
    info.state->updateState(
        [contentOffset = metrics.contentOffset](const ScrollViewState& oldData)
            -> ScrollViewShadowNode::ConcreteState::SharedData {
          if (oldData.contentOffset == contentOffset) {
            return nullptr;
          }
          auto newData = oldData;
          newData.contentOffset = contentOffset;
          return std::make_shared<const ScrollViewState>(newData);
        });
  }

  const auto now = HighResTimeStamp::now();
  if (!info.eventEmitter ||
      (info.lastScrollEventTime &&
       now - *info.lastScrollEventTime <= info.scrollEventThrottle)) {
    return;
  }
  info.lastScrollEventTime = now;
  ScrollEvent event;
  event.contentOffset = metrics.contentOffset;
  event.contentSize = metrics.contentSize;
  event.containerSize = metrics.containerSize;
  event.zoomScale = 1;
  event.timestamp = static_cast<Float>(now.toDOMHighResTimeStamp() / 1000);
  info.eventEmitter->onScroll(event);
}

GtkMountingManager::GtkMountingManager(
    std::shared_ptr<const ContextContainer> contextContainer)
    : textLayoutManager_(
          std::make_shared<const TextLayoutManager>(contextContainer)) {}

GtkMountingManager::~GtkMountingManager() noexcept {
  // Before the views their editors live in.
  textInputs_.clear();
  for (auto& [tag, widget] : views_) {
    g_object_unref(widget);
  }
}

GtkWidget* GtkMountingManager::createSurfaceView(
    SurfaceId surfaceId,
    SurfaceResizeCallback onResize) {
  GtkWidget* widget = createViewWidget(surfaceId);
  views_[surfaceId] = GTK_WIDGET(g_object_ref_sink(widget));
  setViewResizeCallback(RNGTK_VIEW(widget), std::move(onResize));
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
  if (!hit) {
    return std::nullopt;
  }
  auto eventEmitter = eventEmitters_.find(hit->tag);
  return TouchTarget{
      .tag = hit->tag,
      .point = hit->point,
      .eventEmitter = eventEmitter != eventEmitters_.end()
          ? eventEmitter->second
          : nullptr};
}

std::vector<PointerTarget> GtkMountingManager::findPointerTargets(
    SurfaceId surfaceId,
    Point point) const {
  auto root = views_.find(surfaceId);
  if (root == views_.end()) {
    return {};
  }
  auto hit = hitTestView(RNGTK_VIEW(root->second), point);
  if (!hit) {
    return {};
  }
  auto hitView = views_.find(hit->tag);
  if (hitView == views_.end()) {
    return {};
  }

  std::vector<PointerTarget> targets;
  const graphene_point_t surfacePoint{point.x, point.y};
  for (GtkWidget* widget = hitView->second; widget != nullptr;
       widget = gtk_widget_get_parent(widget)) {
    // Skips the GTK widgets between views, such as a ScrollView's.
    if (!RNGTK_IS_VIEW(widget)) {
      continue;
    }
    const Tag tag = viewTag(RNGTK_VIEW(widget));
    // GTK knows every transform in between, scrolling included.
    graphene_point_t viewPoint{};
    if (!gtk_widget_compute_point(
            root->second, widget, &surfacePoint, &viewPoint)) {
      continue;
    }
    auto eventEmitter = eventEmitters_.find(tag);
    auto events = viewEvents_.find(tag);
    targets.push_back(PointerTarget{
        .tag = tag,
        .point = {.x = viewPoint.x, .y = viewPoint.y},
        .eventEmitter = eventEmitter != eventEmitters_.end()
            ? eventEmitter->second
            : nullptr,
        .events = events != viewEvents_.end() ? events->second : ViewEvents{}});
    if (widget == root->second) {
      break;
    }
  }
  return targets;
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
    schedulerTaskExecutor(
        [surfaceId](Scheduler& scheduler) { scheduler.reportMount(surfaceId); });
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

  switch (mutation.type) {
    case ShadowViewMutation::Create: {
      const auto& shadowView = mutation.newChildShadowView;
      GtkWidget* widget = createViewWidget(shadowView.tag);
      views_[shadowView.tag] = GTK_WIDGET(g_object_ref_sink(widget));
      if (isScrollView(shadowView)) {
        makeViewScrollable(RNGTK_VIEW(widget));
        setViewScrollCallback(
            RNGTK_VIEW(widget),
            [weakThis = weak_from_this(),
             tag = shadowView.tag](const ScrollMetrics& metrics) {
              if (auto strongThis = weakThis.lock()) {
                strongThis->onScroll(tag, metrics);
              }
            });
      }
      if (std::string_view{shadowView.componentName} == "TextInput") {
        textInputs_[shadowView.tag] = std::make_unique<TextInputController>(
            RNGTK_VIEW(widget), textLayoutManager_);
      }
      updateView(widget, shadowView);
      break;
    }
    case ShadowViewMutation::Delete: {
      const auto tag = mutation.oldChildShadowView.tag;
      // Before the view its editor lives in.
      textInputs_.erase(tag);
      if (auto it = views_.find(tag); it != views_.end()) {
        g_object_unref(it->second);
        views_.erase(it);
      }
      eventEmitters_.erase(tag);
      viewEvents_.erase(tag);
      scrollViews_.erase(tag);
      break;
    }
    case ShadowViewMutation::Insert: {
      GtkWidget* parent = find(mutation.parentTag);
      GtkWidget* child = find(mutation.newChildShadowView.tag);
      if (parent == nullptr || child == nullptr) {
        break;
      }
      insertViewChild(RNGTK_VIEW(parent), child, mutation.index);
      updateView(child, mutation.newChildShadowView);
      break;
    }
    case ShadowViewMutation::Remove: {
      if (GtkWidget* child = find(mutation.oldChildShadowView.tag)) {
        removeViewChild(child);
      }
      break;
    }
    case ShadowViewMutation::Update: {
      if (GtkWidget* widget = find(mutation.newChildShadowView.tag)) {
        updateView(widget, mutation.newChildShadowView);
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
  runOnMainThread([weakThis = weak_from_this(),
                   tag = shadowView.tag,
                   commandName,
                   args] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->runCommand(tag, commandName, args);
    }
  });
}

void GtkMountingManager::runCommand(
    Tag tag,
    const std::string& commandName,
    const folly::dynamic& args) {
  auto view = views_.find(tag);
  if (view == views_.end()) {
    return;
  }
  if (auto textInput = textInputs_.find(tag); textInput != textInputs_.end()) {
    textInput->second->runCommand(commandName, args);
    return;
  }
  if (scrollViews_.contains(tag)) {
    auto* scrollView = RNGTK_VIEW(view->second);
    if (commandName == "scrollTo") {
      scrollViewTo(
          scrollView,
          Point{
              .x = static_cast<Float>(args[0].asDouble()),
              .y = static_cast<Float>(args[1].asDouble())},
          args[2].asBool());
      return;
    }
    if (commandName == "scrollToEnd") {
      scrollViewToEnd(scrollView, args[0].asBool());
      return;
    }
    if (commandName == "flashScrollIndicators") {
      // GTK shows its overlay scrollbars whenever the pointer moves.
      return;
    }
  }
  LOG(WARNING) << "Unsupported command " << commandName << " on view " << tag;
}

ComponentRegistryFactory GtkMountingManager::getComponentRegistryFactory() {
  return getDefaultComponentRegistryFactory();
}

void GtkMountingManager::setSchedulerTaskExecutor(
    SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept {
  // Called on the thread that creates or destroys the React instance, which
  // is a reload thread when Metro reloads the app.
  std::scoped_lock lock(schedulerTaskExecutorMutex_);
  schedulerTaskExecutor_ = std::move(schedulerTaskExecutor);
}

} // namespace rngtk
