#include "ToastOverlayComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <rngtk/Slot.h>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

constexpr char kToastIdKey[] = "rngtk-toast-id";

} // namespace

ToastOverlayComponentView::ToastOverlayComponentView(RngtkView* view)
    : ComponentView(view),
      overlay_(ADW_TOAST_OVERLAY(adw_toast_overlay_new())),
      // GTK fills it under the toasts.
      child_({}, [this](GtkWidget* child) {
        adw_toast_overlay_set_child(overlay_, child);
      }) {
  setViewNativeChild(view_, GTK_WIDGET(overlay_));
}

ToastOverlayComponentView::~ToastOverlayComponentView() {
  // The overlay dismisses its toasts as it goes, which JavaScript does
  // itself as it unmounts the overlay.
  for (const auto& [id, toast] : toasts_) {
    g_signal_handlers_disconnect_by_data(toast.get(), this);
  }
  child_.set(nullptr);
  setViewNativeChild(view_, nullptr);
}

void ToastOverlayComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "child" || child_.get() != nullptr) {
    LOG(WARNING) << "A ToastOverlay's child must be its one slot";
    return;
  }
  child_.set(child);
}

void ToastOverlayComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == child_.get()) {
    child_.set(nullptr);
  }
}

void ToastOverlayComponentView::handleCommand(
    const std::string& name,
    const folly::dynamic& args) {
  if (name == "addToast") {
    addToast(
        static_cast<int>(args[0].asInt()),
        args[1].asString(),
        args[2].asString(),
        args[3].asBool(),
        static_cast<int>(args[4].asInt()));
  } else if (name == "dismissToast") {
    if (auto toast = toasts_.find(static_cast<int>(args[0].asInt()));
        toast != toasts_.end()) {
      adw_toast_dismiss(toast->second.get());
    }
  } else {
    ComponentView::handleCommand(name, args);
  }
}

void ToastOverlayComponentView::addToast(
    int id,
    const std::string& title,
    const std::string& buttonLabel,
    bool highPriority,
    int timeout) {
  g_autoptr(AdwToast) toast = adw_toast_new(title.c_str());
  // Its title is text, not Pango markup.
  adw_toast_set_use_markup(toast, FALSE);
  if (!buttonLabel.empty()) {
    adw_toast_set_button_label(toast, buttonLabel.c_str());
  }
  adw_toast_set_priority(
      toast,
      highPriority ? ADW_TOAST_PRIORITY_HIGH : ADW_TOAST_PRIORITY_NORMAL);
  adw_toast_set_timeout(toast, static_cast<guint>(timeout));
  g_object_set_data(G_OBJECT(toast), kToastIdKey, GINT_TO_POINTER(id));
  g_signal_connect(toast, "button-clicked", G_CALLBACK(onButtonClicked), this);
  g_signal_connect(toast, "dismissed", G_CALLBACK(onDismissed), this);
  toasts_.emplace(id, GObjectRef<AdwToast>(ADW_TOAST(g_object_ref(toast))));
  adw_toast_overlay_add_toast(overlay_, g_steal_pointer(&toast));
}

void ToastOverlayComponentView::onButtonClicked(
    AdwToast* toast,
    gpointer self) {
  auto* overlay = static_cast<ToastOverlayComponentView*>(self);
  if (const auto* emitter =
          overlay->eventEmitterAs<AdwToastOverlayEventEmitter>()) {
    emitter->onToastButtonPress({.id = idOf(toast)});
  }
}

void ToastOverlayComponentView::onDismissed(AdwToast* toast, gpointer self) {
  auto* overlay = static_cast<ToastOverlayComponentView*>(self);
  const int id = idOf(toast);
  g_signal_handlers_disconnect_by_data(toast, overlay);
  if (const auto* emitter =
          overlay->eventEmitterAs<AdwToastOverlayEventEmitter>()) {
    emitter->onToastDismiss({.id = id});
  }
  // Last, as it releases the toast.
  overlay->toasts_.erase(id);
}

int ToastOverlayComponentView::idOf(AdwToast* toast) {
  return GPOINTER_TO_INT(g_object_get_data(G_OBJECT(toast), kToastIdKey));
}

} // namespace rngtk::adwaita
