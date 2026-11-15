#include "DialogComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/Slot.h>
#include <rngtk/View.h>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// libadwaita's enum, which codegen's for the prop shares its name with.
::AdwDialogPresentationMode adwaitaPresentationMode(
    const AdwDialogProps& props) {
  switch (props.presentationMode) {
    case facebook::react::AdwDialogPresentationMode::Floating:
      return ADW_DIALOG_FLOATING;
    case facebook::react::AdwDialogPresentationMode::BottomSheet:
      return ADW_DIALOG_BOTTOM_SHEET;
    default:
      return ADW_DIALOG_AUTO;
  }
}

// How the dialog holds its slot: filling it along each axis the props give a
// content size on, and as large as what it holds along the others.
HeldAlignment alignmentOf(const AdwDialogProps& props) {
  return {
      .horizontal = props.contentWidth > 0 ? GTK_ALIGN_FILL : GTK_ALIGN_START,
      .vertical = props.contentHeight > 0 ? GTK_ALIGN_FILL : GTK_ALIGN_START};
}

} // namespace

DialogComponentView::DialogComponentView(RngtkView* view)
    : ComponentView(view),
      dialog_(ADW_DIALOG(g_object_ref_sink(adw_dialog_new()))) {
  // Closing is JavaScript's to decide, as a Modal's is: the user's ways to
  // close it ask it to.
  adw_dialog_set_can_close(dialog_, FALSE);
  g_signal_connect(
      dialog_, "close-attempt", G_CALLBACK(onCloseAttempt), this);
  g_signal_connect(dialog_, "closed", G_CALLBACK(onClosed), this);
  // It shows nothing where React Native puts it.
  gtk_widget_set_can_target(GTK_WIDGET(view_), FALSE);
  g_signal_connect(view_, "map", G_CALLBACK(onViewMapped), this);
}

DialogComponentView::~DialogComponentView() {
  g_signal_handlers_disconnect_by_data(view_, this);
  g_signal_handlers_disconnect_by_data(dialog_, this);
  if (presented_) {
    adw_dialog_force_close(dialog_);
  }
  hold(nullptr);
  g_object_unref(dialog_);
}

void DialogComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "child" ||
      (child_ != nullptr && child_->get() != nullptr)) {
    LOG(WARNING) << "A Dialog's child must be its one slot";
    return;
  }
  hold(child);
}

void DialogComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child_ != nullptr && child == child_->get()) {
    hold(nullptr);
  }
}

void DialogComponentView::hold(RngtkView* child) {
  if (child_ != nullptr && child_->get() != nullptr) {
    setViewTakesSurfaceInput(child_->get(), false);
    child_->set(nullptr);
  }
  if (child == nullptr) {
    return;
  }
  child_ = std::make_unique<HeldView>(alignment_, [this](GtkWidget* widget) {
    adw_dialog_set_child(dialog_, widget);
  });
  child_->set(child);
  setViewTakesSurfaceInput(child, true);
}

void DialogComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwDialogProps&>(*props);
  adw_dialog_set_title(dialog_, newProps.title.c_str());
  adw_dialog_set_presentation_mode(dialog_, adwaitaPresentationMode(newProps));
  // Each size it has none of follows what it holds.
  adw_dialog_set_content_width(
      dialog_,
      newProps.contentWidth > 0 ? static_cast<int>(newProps.contentWidth)
                                : -1);
  adw_dialog_set_content_height(
      dialog_,
      newProps.contentHeight > 0 ? static_cast<int>(newProps.contentHeight)
                                 : -1);
  adw_dialog_set_follows_content_size(
      dialog_, newProps.contentWidth <= 0 && newProps.contentHeight <= 0);
  const auto alignment = alignmentOf(newProps);
  if (alignment.horizontal != alignment_.horizontal ||
      alignment.vertical != alignment_.vertical) {
    alignment_ = alignment;
    // Held again, aligned anew.
    if (child_ != nullptr && child_->get() != nullptr) {
      hold(child_->get());
    }
  }
}

void DialogComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  updatePresentation();
}

void DialogComponentView::updatePresentation() {
  if (!props_) {
    return;
  }
  const bool visible = propsAs<AdwDialogProps>().visible;
  if (visible && !presented_) {
    // Once in a window, which it shows over (onViewMapped).
    if (!gtk_widget_get_mapped(GTK_WIDGET(view_))) {
      return;
    }
    presented_ = true;
    adw_dialog_present(dialog_, GTK_WIDGET(view_));
  } else if (!visible && presented_) {
    adw_dialog_force_close(dialog_);
  }
}

void DialogComponentView::onViewMapped(GtkWidget* /*view*/, gpointer self) {
  static_cast<DialogComponentView*>(self)->updatePresentation();
}

void DialogComponentView::onCloseAttempt(
    AdwDialog* /*dialog*/,
    gpointer self) {
  if (const auto* emitter =
          static_cast<DialogComponentView*>(self)
              ->eventEmitterAs<AdwDialogEventEmitter>()) {
    emitter->onRequestClose({});
  }
}

void DialogComponentView::onClosed(AdwDialog* /*dialog*/, gpointer self) {
  auto* dialog = static_cast<DialogComponentView*>(self);
  dialog->presented_ = false;
  if (const auto* emitter = dialog->eventEmitterAs<AdwDialogEventEmitter>()) {
    emitter->onDismiss({});
  }
}

} // namespace rngtk::adwaita
