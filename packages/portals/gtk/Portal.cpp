#include "Portal.h"

#include <gio/gio.h>

namespace rngtk::portals {

XdpPortal* portal(std::string& error) {
  static XdpPortal* instance = nullptr;
  if (instance == nullptr) {
    GError* failure = nullptr;
    instance = xdp_portal_initable_new(&failure);
    if (instance == nullptr) {
      error =
          "The desktop's portal is unavailable: " + portalErrorMessage(failure);
      g_error_free(failure);
    }
  }
  return instance;
}

std::string portalErrorMessage(GError* error) {
  g_dbus_error_strip_remote_error(error);
  return error->message;
}

} // namespace rngtk::portals
