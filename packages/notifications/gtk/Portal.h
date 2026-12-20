#pragma once

#include <libportal/portal.h>

#include <string>

namespace rngtk::notifications {

// The process's one XdpPortal, made on first use, or null with why it
// can't be, as when there is no session bus. libportal calls back on the
// main loop, so only the main thread uses it.
XdpPortal* portal(std::string& error);

// What a portal's call failed with, without GDBus's remote error name: the
// portal's own message.
std::string portalErrorMessage(GError* error);

} // namespace rngtk::notifications
