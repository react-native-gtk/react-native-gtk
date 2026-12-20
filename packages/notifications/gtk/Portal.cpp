#include "Portal.h"

#include <gio/gio.h>

namespace rngtk::notifications {

XdpPortal* portal(std::string& error) {
  static XdpPortal* instance = nullptr;
  if (instance == nullptr) {
    g_autoptr(GError) failure = nullptr;
    instance = xdp_portal_initable_new(&failure);
    if (instance == nullptr) {
      error =
          "The desktop's portal is unavailable: " + portalErrorMessage(failure);
    }
  }
  return instance;
}

std::string portalErrorMessage(GError* error) {
  g_dbus_error_strip_remote_error(error);
  return error->message;
}

} // namespace rngtk::notifications
