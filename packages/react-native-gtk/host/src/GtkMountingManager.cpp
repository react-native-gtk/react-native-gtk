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

void updateView(GtkWidget* widget, const ShadowView& shadowView) {
  auto* view = RNGTK_VIEW(widget);
  setViewFrame(view, shadowView.layoutMetrics.frame);
  // Every host component's props derive from ViewProps.
  if (const auto* props =
          dynamic_cast<const ViewProps*>(shadowView.props.get())) {
    setViewStyle(view, resolveViewStyle(*props, shadowView.layoutMetrics));
    setViewPointerEvents(view, props->pointerEvents);
    gtk_widget_set_opacity(widget, props->opacity);
  }
  if (std::string_view{shadowView.componentName} == "Paragraph") {
    updateParagraphText(view, shadowView);
  }
}

} // namespace

GtkMountingManager::~GtkMountingManager() noexcept {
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

void GtkMountingManager::executeMount(
    SurfaceId surfaceId,
    MountingTransaction&& mountingTransaction) {
  auto transaction =
      std::make_shared<MountingTransaction>(std::move(mountingTransaction));
  runOnMainThread([weakThis = weak_from_this(), surfaceId, transaction] {
    if (auto strongThis = weakThis.lock()) {
      strongThis->applyMount(surfaceId, *transaction);
    }
  });
}

void GtkMountingManager::applyMount(
    SurfaceId surfaceId,
    const MountingTransaction& mountingTransaction) {
  for (const auto& mutation : mountingTransaction.getMutations()) {
    applyMutation(mutation);
  }

  if (schedulerTaskExecutor_) {
    schedulerTaskExecutor_(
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

  const auto updateEventEmitter = [this](const ShadowView& shadowView) {
    eventEmitters_[shadowView.tag] =
        std::dynamic_pointer_cast<const TouchEventEmitter>(
            shadowView.eventEmitter);
  };

  switch (mutation.type) {
    case ShadowViewMutation::Create: {
      const auto& shadowView = mutation.newChildShadowView;
      GtkWidget* widget = createViewWidget(shadowView.tag);
      views_[shadowView.tag] = GTK_WIDGET(g_object_ref_sink(widget));
      updateView(widget, shadowView);
      updateEventEmitter(shadowView);
      break;
    }
    case ShadowViewMutation::Delete: {
      const auto tag = mutation.oldChildShadowView.tag;
      if (auto it = views_.find(tag); it != views_.end()) {
        g_object_unref(it->second);
        views_.erase(it);
      }
      eventEmitters_.erase(tag);
      break;
    }
    case ShadowViewMutation::Insert: {
      GtkWidget* parent = find(mutation.parentTag);
      GtkWidget* child = find(mutation.newChildShadowView.tag);
      if (parent == nullptr || child == nullptr) {
        break;
      }
      GtkWidget* previousSibling = nullptr;
      for (int i = 0; i < mutation.index; ++i) {
        GtkWidget* next = previousSibling != nullptr
            ? gtk_widget_get_next_sibling(previousSibling)
            : gtk_widget_get_first_child(parent);
        if (next == nullptr) {
          break;
        }
        previousSibling = next;
      }
      gtk_widget_insert_after(child, parent, previousSibling);
      updateView(child, mutation.newChildShadowView);
      break;
    }
    case ShadowViewMutation::Remove: {
      if (GtkWidget* child = find(mutation.oldChildShadowView.tag)) {
        gtk_widget_unparent(child);
      }
      break;
    }
    case ShadowViewMutation::Update: {
      if (GtkWidget* widget = find(mutation.newChildShadowView.tag)) {
        updateView(widget, mutation.newChildShadowView);
        updateEventEmitter(mutation.newChildShadowView);
      }
      break;
    }
  }
}

void GtkMountingManager::dispatchCommand(
    const ShadowView& shadowView,
    const std::string& commandName,
    const folly::dynamic& /*args*/) {
  LOG(WARNING) << "Unsupported command " << commandName << " on "
               << shadowView.componentName;
}

ComponentRegistryFactory GtkMountingManager::getComponentRegistryFactory() {
  return getDefaultComponentRegistryFactory();
}

void GtkMountingManager::setSchedulerTaskExecutor(
    SchedulerTaskExecutor&& schedulerTaskExecutor) noexcept {
  schedulerTaskExecutor_ = std::move(schedulerTaskExecutor);
}

} // namespace rngtk
