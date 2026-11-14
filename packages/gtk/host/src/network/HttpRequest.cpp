#include "network/HttpRequest.h"

#include "network/NetworkThread.h"

#include <atomic>
#include <utility>

namespace rngtk {

namespace {

constexpr gsize kReadChunkSize = 64 * 1024;

// The requests sent that haven't ended.
std::atomic<int> requestsInFlight{0};

std::string uriString(GUri* uri) {
  gchar* string = g_uri_to_string(uri);
  std::string result = string;
  g_free(string);
  return result;
}

} // namespace

std::shared_ptr<HttpRequest>
HttpRequest::send(SoupMessage* message, guint timeoutMs, Callbacks callbacks) {
  // The constructor is private, so make_shared cannot call it.
  auto request = std::shared_ptr<HttpRequest>(
      new HttpRequest(message, std::move(callbacks)));
  if (request->callbacks_.onUploadProgress) {
    g_signal_connect(
        message,
        "wrote-body-data",
        G_CALLBACK(+[](SoupMessage* message, guint chunkSize, gpointer data) {
          auto& request = *static_cast<HttpRequest*>(data);
          request.sent_ += chunkSize;
          request.callbacks_.onUploadProgress(
              request.sent_,
              soup_message_headers_get_content_length(
                  soup_message_get_request_headers(message)));
        }),
        request.get());
  }
  if (timeoutMs > 0) {
    request->timeoutSource_ = g_timeout_source_new(timeoutMs);
    g_source_set_callback(
        request->timeoutSource_,
        [](gpointer data) -> gboolean {
          auto& request = *static_cast<HttpRequest*>(data);
          request.timedOut_ = true;
          g_cancellable_cancel(request.cancellable_);
          return G_SOURCE_REMOVE;
        },
        request.get(),
        nullptr);
    g_source_attach(
        request->timeoutSource_, g_main_context_get_thread_default());
  }
  request->self_ = request;
  requestsInFlight.fetch_add(1, std::memory_order_relaxed);
  soup_session_send_async(
      NetworkThread::session(),
      message,
      G_PRIORITY_DEFAULT,
      request->cancellable_,
      onSent,
      request.get());
  return request;
}

HttpRequest::HttpRequest(SoupMessage* message, Callbacks callbacks)
    : message_(message),
      callbacks_(std::move(callbacks)),
      cancellable_(g_cancellable_new()) {}

HttpRequest::~HttpRequest() {
  if (timeoutSource_ != nullptr) {
    g_source_destroy(timeoutSource_);
    g_source_unref(timeoutSource_);
  }
  g_signal_handlers_disconnect_by_data(message_, this);
  g_clear_object(&stream_);
  g_object_unref(message_);
  g_object_unref(cancellable_);
}

void HttpRequest::cancel() {
  cancelled_ = true;
  g_cancellable_cancel(cancellable_);
}

bool HttpRequest::anyInFlight() noexcept {
  return requestsInFlight.load(std::memory_order_relaxed) > 0;
}

void HttpRequest::onSent(
    GObject* session,
    GAsyncResult* result,
    gpointer data) {
  auto& request = *static_cast<HttpRequest*>(data);
  // Freed at the end of this call, unless reading keeps it.
  auto self = std::move(request.self_);
  GError* error = nullptr;
  request.stream_ =
      soup_session_send_finish(SOUP_SESSION(session), result, &error);
  if (request.stream_ == nullptr) {
    request.complete(error->message);
    g_error_free(error);
    return;
  }
  SoupMessageHeaders* headers =
      soup_message_get_response_headers(request.message_);
  Response response{
      .status = soup_message_get_status(request.message_),
      .url = uriString(soup_message_get_uri(request.message_)),
      .contentLength = soup_message_headers_get_encoding(headers) ==
              SOUP_ENCODING_CONTENT_LENGTH
          ? soup_message_headers_get_content_length(headers)
          : -1};
  soup_message_headers_foreach(
      headers,
      [](const char* name, const char* value, gpointer data) {
        static_cast<HttpHeaders*>(data)->emplace_back(name, value);
      },
      &response.headers);
  if (request.cancelled_) {
    request.complete("");
    return;
  }
  request.callbacks_.onResponse(response);
  request.self_ = std::move(self);
  request.readNext();
}

void HttpRequest::readNext() {
  g_input_stream_read_bytes_async(
      stream_, kReadChunkSize, G_PRIORITY_DEFAULT, cancellable_, onRead, this);
}

void HttpRequest::onRead(GObject* stream, GAsyncResult* result, gpointer data) {
  auto& request = *static_cast<HttpRequest*>(data);
  auto self = std::move(request.self_);
  GError* error = nullptr;
  GBytes* bytes =
      g_input_stream_read_bytes_finish(G_INPUT_STREAM(stream), result, &error);
  if (bytes == nullptr) {
    request.complete(error->message);
    g_error_free(error);
    return;
  }
  gsize size = 0;
  const auto* chunk = static_cast<const char*>(g_bytes_get_data(bytes, &size));
  if (size == 0 || request.cancelled_) {
    request.complete("");
  } else {
    request.callbacks_.onData(chunk, size);
    request.self_ = std::move(self);
    request.readNext();
  }
  g_bytes_unref(bytes);
}

void HttpRequest::complete(const std::string& error) {
  // A request ends here, however it does, though what started it may keep it:
  // closing the stream gives its connection back to the session, for the next
  // request, and letting go of the callbacks whatever they hold, which often
  // holds this request.
  g_clear_object(&stream_);
  requestsInFlight.fetch_sub(1, std::memory_order_relaxed);
  const Callbacks callbacks = std::exchange(callbacks_, {});
  if (!cancelled_) {
    callbacks.onComplete(
        timedOut_ ? "The request timed out" : error, timedOut_);
  }
}

} // namespace rngtk
