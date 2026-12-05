#include "app/ScreenReaderStatus.h"

namespace rngtk {

ScreenReaderStatus::ScreenReaderStatus(
    std::shared_ptr<DesktopSettings> desktopSettings)
    : desktopSettings_(std::move(desktopSettings)),
      cancellable_(g_cancellable_new()) {
  g_dbus_proxy_new_for_bus(
      G_BUS_TYPE_SESSION,
      G_DBUS_PROXY_FLAGS_DO_NOT_AUTO_START,
      nullptr,
      "org.a11y.Bus",
      "/org/a11y/bus",
      "org.a11y.Status",
      cancellable_,
      onProxyReady,
      this);
}

ScreenReaderStatus::~ScreenReaderStatus() {
  g_cancellable_cancel(cancellable_);
  g_clear_object(&cancellable_);
  if (proxy_ != nullptr) {
    g_signal_handlers_disconnect_by_data(proxy_, this);
    g_clear_object(&proxy_);
  }
}

void ScreenReaderStatus::onProxyReady(
    GObject* /*source*/,
    GAsyncResult* result,
    gpointer self) {
  GDBusProxy* proxy = g_dbus_proxy_new_for_bus_finish(result, nullptr);
  // Without a session bus, or once cancelled, as the host stops.
  if (proxy == nullptr) {
    return;
  }
  auto* status = static_cast<ScreenReaderStatus*>(self);
  status->proxy_ = proxy;
  g_signal_connect(
      proxy, "g-properties-changed", G_CALLBACK(onPropertiesChanged), status);
  status->update();
}

void ScreenReaderStatus::onPropertiesChanged(
    GDBusProxy* /*proxy*/,
    GVariant* /*changed*/,
    GStrv /*invalidated*/,
    gpointer self) {
  static_cast<ScreenReaderStatus*>(self)->update();
}

void ScreenReaderStatus::update() {
  bool enabled = false;
  g_autoptr(GVariant) value =
      g_dbus_proxy_get_cached_property(proxy_, "ScreenReaderEnabled");
  if (value != nullptr) {
    enabled = g_variant_get_boolean(value) != FALSE;
  }
  auto accessibility = desktopSettings_->accessibility();
  accessibility.screenReaderEnabled = enabled;
  desktopSettings_->setAccessibility(accessibility);
}

} // namespace rngtk
