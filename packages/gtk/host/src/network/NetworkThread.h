#pragma once

#include <libsoup/soup.h>

#include <functional>
#include <string>

namespace rngtk {

// The thread that owns the libsoup session, shared by HTTP and WebSocket
// clients. It runs its own GLib main context, never the main thread's: React
// Native waits for some requests synchronously, and may do so on the main
// thread.
class NetworkThread {
 public:
  // Runs `task` on the network thread: at once when called from it,
  // otherwise as soon as the thread gets to it.
  static void post(std::function<void()> task);

  // Runs `work`, which blocks, such as reading files, on GLib's thread pool,
  // then `done` on the network thread. Network thread only.
  static void runBlocking(
      std::function<void()> work,
      std::function<void()> done);

  // Keeps the session's cookies in `file`, an SQLite database, across runs,
  // as Android and iOS keep an app's cookies. Call before any request.
  static void keepCookiesIn(const std::string& file);

  // Keeps the session's responses in `directory`, a disk cache, as Android
  // and iOS keep an app's (HttpCache.h). Call before any request.
  static void cacheResponsesIn(const std::string& directory);

  // The session for all requests. Network thread only.
  static SoupSession* session();
};

} // namespace rngtk
