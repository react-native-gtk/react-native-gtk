#include "components/ModalHostViewComponentView.h"

#include "app/ReducedMotion.h"

#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>

#include <algorithm>
#include <cmath>

namespace rngtk {

using namespace facebook::react;

namespace {

// As long as an animated scroll takes.
constexpr gint64 kTransitionDurationUs = 250'000;

} // namespace

ModalHostViewComponentView::ModalHostViewComponentView(
    RngtkView* view,
    std::shared_ptr<const Windows> windows)
    : ComponentView(view),
      windows_(std::move(windows)),
      layer_(GTK_WIDGET(g_object_ref_sink(g_object_new(
          GTK_TYPE_FIXED,
          // A modal dialog to assistive technologies, which see only it
          // while it shows, as VoiceOver sees only a modal on iOS.
          "accessible-role",
          GTK_ACCESSIBLE_ROLE_DIALOG,
          nullptr)))) {
  gtk_accessible_update_property(
      GTK_ACCESSIBLE(layer_), GTK_ACCESSIBLE_PROPERTY_MODAL, TRUE, -1);
  // React Native lays the view out at the window's size where the Modal is,
  // over what is around it; it shows nothing there.
  gtk_widget_set_can_target(GTK_WIDGET(view_), FALSE);
  g_signal_connect(view_, "map", G_CALLBACK(onViewMapChanged), this);
  g_signal_connect(view_, "unmap", G_CALLBACK(onViewMapChanged), this);
  // The layer, or something in it, has the focus while it shows.
  GtkEventController* shortcuts = gtk_shortcut_controller_new();
  gtk_shortcut_controller_add_shortcut(
      GTK_SHORTCUT_CONTROLLER(shortcuts),
      gtk_shortcut_new(
          gtk_keyval_trigger_new(GDK_KEY_Escape, GdkModifierType{}),
          gtk_callback_action_new(onEscape, this, nullptr)));
  gtk_widget_add_controller(layer_, shortcuts);
}

ModalHostViewComponentView::~ModalHostViewComponentView() {
  g_signal_handlers_disconnect_by_data(view_, this);
  dismiss();
  g_clear_object(&layer_);
}

void ModalHostViewComponentView::mountChild(RngtkView* child, int index) {
  // At the layer's top left, as React Native lays a Modal's content out from
  // the window's.
  gtk_fixed_put(GTK_FIXED(layer_), GTK_WIDGET(child), 0, 0);
  GtkWidget* sibling = gtk_widget_get_first_child(layer_);
  for (int i = 0; i < index && sibling != nullptr; ++i) {
    sibling = gtk_widget_get_next_sibling(sibling);
  }
  if (sibling != GTK_WIDGET(child)) {
    gtk_widget_insert_before(GTK_WIDGET(child), layer_, sibling);
  }
  applyProgress();
}

void ModalHostViewComponentView::unmountChild(RngtkView* child, int /*index*/) {
  gtk_fixed_remove(GTK_FIXED(layer_), GTK_WIDGET(child));
}

void ModalHostViewComponentView::windowsChanged(const Windows& /*windows*/) {
  updateScreenSize();
}

void ModalHostViewComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ =
      std::static_pointer_cast<const ModalHostViewShadowNode::ConcreteState>(
          state);
  updateScreenSize();
}

void ModalHostViewComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  updatePresentation();
}

void ModalHostViewComponentView::updateScreenSize() {
  const auto window = windows_->windowStateOf(GTK_WIDGET(view_));
  if (!window || !state_) {
    return;
  }
  const auto size = window->metrics.window;
  if (state_->getData().screenSize != size) {
    state_->updateState(ModalHostViewState{size});
  }
}

void ModalHostViewComponentView::updatePresentation() {
  // Leaving the window hides the layer at once (onViewMapChanged).
  if (!props_ || !gtk_widget_get_mapped(GTK_WIDGET(view_))) {
    return;
  }
  if (!propsAs<ModalHostViewProps>().visible) {
    if (layerShown_ && showing_) {
      transition(false);
    }
    return;
  }
  if (!layerShown_) {
    // Once laid out at the window's size, so it shows at that size.
    const auto size =
        state_ ? state_->getData().screenSize : facebook::react::Size{};
    if (size.width <= 0 || size.height <= 0 ||
        layoutMetrics_.frame.size != size || !showSurfaceLayer(view_, layer_)) {
      return;
    }
    layerShown_ = true;
    progress_ = 0;
  }
  if (!showing_) {
    transition(true);
  }
}

void ModalHostViewComponentView::transition(bool show) {
  showing_ = show;
  if (propsAs<ModalHostViewProps>().animationType ==
          ModalHostViewAnimationType::None ||
      prefersReducedMotion(gtk_widget_get_settings(layer_))) {
    if (transitionTickId_ != 0) {
      gtk_widget_remove_tick_callback(layer_, transitionTickId_);
      transitionTickId_ = 0;
    }
    progress_ = show ? 1 : 0;
    applyProgress();
    finishTransition();
    return;
  }
  applyProgress();
  if (transitionTickId_ == 0) {
    lastFrameTime_ = 0;
    transitionTickId_ =
        gtk_widget_add_tick_callback(layer_, onTransitionTick, this, nullptr);
  }
}

gboolean ModalHostViewComponentView::onTransitionTick(
    GtkWidget* /*layer*/,
    GdkFrameClock* frameClock,
    gpointer self) {
  auto* componentView = static_cast<ModalHostViewComponentView*>(self);
  const gint64 frameTime = gdk_frame_clock_get_frame_time(frameClock);
  if (componentView->lastFrameTime_ != 0) {
    const double step =
        static_cast<double>(frameTime - componentView->lastFrameTime_) /
        kTransitionDurationUs;
    componentView->progress_ = std::clamp(
        componentView->progress_ + (componentView->showing_ ? step : -step),
        0.0,
        1.0);
  }
  componentView->lastFrameTime_ = frameTime;
  componentView->applyProgress();
  if (componentView->progress_ != (componentView->showing_ ? 1.0 : 0.0)) {
    return G_SOURCE_CONTINUE;
  }
  componentView->transitionTickId_ = 0;
  componentView->finishTransition();
  return G_SOURCE_REMOVE;
}

void ModalHostViewComponentView::finishTransition() {
  const auto* eventEmitter = eventEmitterAs<ModalHostViewEventEmitter>();
  if (showing_) {
    if (eventEmitter != nullptr) {
      eventEmitter->onShow({});
    }
    return;
  }
  hideSurfaceLayer(layer_);
  layerShown_ = false;
  if (eventEmitter != nullptr) {
    eventEmitter->onDismiss({});
  }
}

void ModalHostViewComponentView::applyProgress() {
  if (!props_) {
    return;
  }
  const auto animationType = propsAs<ModalHostViewProps>().animationType;
  // Ease out: fast at first, settling as it shows, and the reverse as it
  // hides.
  const double eased = 1 - std::pow(1 - progress_, 3);
  gtk_widget_set_opacity(
      layer_, animationType == ModalHostViewAnimationType::Fade ? eased : 1);
  // A slide comes up from the bottom of the window.
  const float offset =
      animationType == ModalHostViewAnimationType::Slide && state_
      ? static_cast<float>((1 - eased) * state_->getData().screenSize.height)
      : 0;
  const graphene_point_t origin{0, offset};
  for (GtkWidget* child = gtk_widget_get_first_child(layer_); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    GskTransform* transform = gsk_transform_translate(nullptr, &origin);
    gtk_fixed_set_child_transform(GTK_FIXED(layer_), child, transform);
    gsk_transform_unref(transform);
  }
}

void ModalHostViewComponentView::dismiss() {
  if (transitionTickId_ != 0) {
    gtk_widget_remove_tick_callback(layer_, transitionTickId_);
    transitionTickId_ = 0;
  }
  if (layerShown_) {
    hideSurfaceLayer(layer_);
    layerShown_ = false;
  }
  showing_ = false;
  progress_ = 0;
}

void ModalHostViewComponentView::onViewMapChanged(
    GtkWidget* view,
    gpointer self) {
  auto* componentView = static_cast<ModalHostViewComponentView*>(self);
  if (gtk_widget_get_mapped(view)) {
    componentView->updateScreenSize();
    componentView->updatePresentation();
  } else {
    componentView->dismiss();
  }
}

gboolean ModalHostViewComponentView::onEscape(
    GtkWidget* /*layer*/,
    GVariant* /*arguments*/,
    gpointer self) {
  auto* componentView = static_cast<ModalHostViewComponentView*>(self);
  const auto* eventEmitter =
      componentView->eventEmitterAs<ModalHostViewEventEmitter>();
  if (!componentView->showing_ || eventEmitter == nullptr) {
    return FALSE;
  }
  eventEmitter->onRequestClose({});
  return TRUE;
}

} // namespace rngtk
