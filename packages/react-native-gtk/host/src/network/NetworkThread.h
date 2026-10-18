#pragma once

#include <libsoup/soup.h>

#include <functional>

namespace rngtk {

// The thread that owns the libsoup session, shared by HTTP and WebSocket
// clients. It runs its own GLib main context, never the main thread's:
// React Native waits for some requests synchronously, such as the bundle
// download from Metro, and may do so on the main thread.
class NetworkThread {
 public:
  // Runs `task` on the network thread: at once when called from it,
  // otherwise as soon as the thread gets to it.
  static void post(std::function<void()> task);

  // Like post, but returns once `task` has run.
  static void postAndWait(std::function<void()> task);

  // The session for all requests. Network thread only.
  static SoupSession* session();
};

} // namespace rngtk
