#pragma once

#include <libsoup/soup.h>

#include <cstdint>
#include <functional>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace rngtk {

using HttpHeaders = std::vector<std::pair<std::string, std::string>>;

// An HTTP request, for fetch and XMLHttpRequest or for an image, sent with
// libsoup on the network thread, which runs its callbacks. It ends with
// onComplete, unless it is cancelled: it then calls nothing more. Network
// thread only.
class HttpRequest {
 public:
  struct Response {
    guint status;
    // After redirects.
    std::string url;
    HttpHeaders headers;
    // -1 when the server does not say.
    int64_t contentLength;
  };

  struct Callbacks {
    // As the body goes out. Optional.
    std::function<void(int64_t sent, int64_t total)> onUploadProgress;
    std::function<void(const Response& response)> onResponse;
    // Each chunk of the body, as it arrives.
    std::function<void(const char* data, size_t size)> onData;
    // `error` is empty when the request succeeded.
    std::function<void(const std::string& error, bool timedOut)> onComplete;
  };

  // Sends `message`, which it takes. `timeoutMs` 0 is no timeout.
  static std::shared_ptr<HttpRequest>
  send(SoupMessage* message, guint timeoutMs, Callbacks callbacks);

  ~HttpRequest();
  HttpRequest(const HttpRequest&) = delete;
  HttpRequest& operator=(const HttpRequest&) = delete;

  void cancel();

  // Whether a request has been sent and hasn't ended. Any thread.
  static bool anyInFlight() noexcept;

 private:
  HttpRequest(SoupMessage* message, Callbacks callbacks);

  static void onSent(GObject* session, GAsyncResult* result, gpointer data);
  static void onRead(GObject* stream, GAsyncResult* result, gpointer data);
  void readNext();
  void complete(const std::string& error);

  // Keeps the request while an asynchronous call runs.
  std::shared_ptr<HttpRequest> self_;
  SoupMessage* message_;
  Callbacks callbacks_;
  GCancellable* cancellable_;
  GInputStream* stream_{nullptr};
  GSource* timeoutSource_{nullptr};
  bool timedOut_{false};
  bool cancelled_{false};
  int64_t sent_{0};
};

} // namespace rngtk
