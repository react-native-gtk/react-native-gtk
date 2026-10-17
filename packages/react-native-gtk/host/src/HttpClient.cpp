// The HTTP client React Native uses for fetch, XMLHttpRequest and the bundle
// download from Metro, built on libsoup. ReactCxxPlatform declares
// getHttpClientFactory() and leaves it to each platform. Callbacks run on the
// network thread.

#include "NetworkThread.h"

#include <folly/io/IOBuf.h>
#include <glog/logging.h>
#include <react/http/IHttpClient.h>

#include <memory>

namespace facebook::react {

namespace {

constexpr gsize kReadChunkSize = 64 * 1024;

// One request, from start to completion. Network thread only, apart from
// its creation.
struct Request {
  explicit Request(http::NetworkCallbacks&& callbacks)
      : callbacks(std::move(callbacks)), cancellable(g_cancellable_new()) {}

  ~Request() {
    if (timeoutSource != nullptr) {
      g_source_destroy(timeoutSource);
      g_source_unref(timeoutSource);
    }
    g_clear_object(&stream);
    g_clear_object(&message);
    g_object_unref(cancellable);
  }

  Request(const Request&) = delete;
  Request& operator=(const Request&) = delete;

  http::NetworkCallbacks callbacks;
  GCancellable* cancellable;
  SoupMessage* message{nullptr};
  GInputStream* stream{nullptr};
  GSource* timeoutSource{nullptr};
  bool timedOut{false};
  bool completed{false};
  // The body, when it is delivered whole.
  std::string body;
  int64_t received{0};
  // -1 when the server does not say.
  int64_t total{-1};
  int64_t uploaded{0};
  int64_t uploadTotal{0};
};

using RequestPtr = std::shared_ptr<Request>;

// Keeps a request alive while an asynchronous operation runs.
gpointer hold(const RequestPtr& request) {
  return new RequestPtr(request);
}

RequestPtr release(gpointer data) {
  std::unique_ptr<RequestPtr> holder{static_cast<RequestPtr*>(data)};
  return *holder;
}

void complete(Request& request, const std::string& error) {
  if (request.completed) {
    return;
  }
  request.completed = true;
  if (request.callbacks.onResponseComplete) {
    request.callbacks.onResponseComplete(
        request.timedOut ? "The request timed out" : error, request.timedOut);
  }
}

void completeWithError(Request& request, GError* error) {
  complete(request, error->message);
  g_error_free(error);
}

void readNext(const RequestPtr& request);

void onRead(GObject* stream, GAsyncResult* result, gpointer data) {
  auto request = release(data);
  GError* error = nullptr;
  GBytes* bytes = g_input_stream_read_bytes_finish(
      G_INPUT_STREAM(stream), result, &error);
  if (bytes == nullptr) {
    completeWithError(*request, error);
    return;
  }

  gsize size = 0;
  const auto* chunk = static_cast<const char*>(g_bytes_get_data(bytes, &size));
  auto& callbacks = request->callbacks;
  if (size == 0) {
    g_bytes_unref(bytes);
    if (!callbacks.sendIncrementalUpdates && callbacks.onBody) {
      callbacks.onBody(
          folly::IOBuf::copyBuffer(request->body.data(), request->body.size()));
    }
    complete(*request, "");
    return;
  }

  request->received += static_cast<int64_t>(size);
  if (callbacks.sendIncrementalUpdates && callbacks.onBodyIncremental) {
    callbacks.onBodyIncremental(
        request->received,
        request->total,
        folly::IOBuf::copyBuffer(chunk, size));
  } else {
    request->body.append(chunk, size);
  }
  if (callbacks.sendProgressUpdates && callbacks.onBodyProgress) {
    callbacks.onBodyProgress(request->received, request->total);
  }
  g_bytes_unref(bytes);
  readNext(request);
}

void readNext(const RequestPtr& request) {
  g_input_stream_read_bytes_async(
      request->stream,
      kReadChunkSize,
      G_PRIORITY_DEFAULT,
      request->cancellable,
      onRead,
      hold(request));
}

void onSent(GObject* session, GAsyncResult* result, gpointer data) {
  auto request = release(data);
  GError* error = nullptr;
  request->stream =
      soup_session_send_finish(SOUP_SESSION(session), result, &error);
  if (request->stream == nullptr) {
    completeWithError(*request, error);
    return;
  }

  SoupMessageHeaders* headers =
      soup_message_get_response_headers(request->message);
  if (soup_message_headers_get_encoding(headers) ==
      SOUP_ENCODING_CONTENT_LENGTH) {
    request->total = soup_message_headers_get_content_length(headers);
  }
  if (request->callbacks.onResponse) {
    http::Headers responseHeaders;
    soup_message_headers_foreach(
        headers,
        [](const char* name, const char* value, gpointer data) {
          static_cast<http::Headers*>(data)->emplace_back(name, value);
        },
        &responseHeaders);
    request->callbacks.onResponse(
        static_cast<uint16_t>(soup_message_get_status(request->message)),
        responseHeaders);
  }
  readNext(request);
}

void onWroteBodyData(SoupMessage* /*message*/, guint chunkSize, gpointer data) {
  auto& request = *static_cast<Request*>(data);
  request.uploaded += chunkSize;
  request.callbacks.onUploadProgress(request.uploaded, request.uploadTotal);
}

GBytes* readFormDataFile(const std::string& uri, std::string& error) {
  GFile* file = g_file_new_for_uri(uri.c_str());
  GError* loadError = nullptr;
  gchar* contents = nullptr;
  gsize length = 0;
  const gboolean loaded =
      g_file_load_contents(file, nullptr, &contents, &length, nullptr, &loadError);
  g_object_unref(file);
  if (!loaded) {
    error = loadError->message;
    g_error_free(loadError);
    return nullptr;
  }
  return g_bytes_new_take(contents, length);
}

// Returns an error message when the body cannot be sent. Sets `size` to the
// body's size in bytes.
std::string setRequestBody(
    SoupMessage* message,
    const http::Body& body,
    int64_t& size) {
  size = 0;
  GBytes* bytes = nullptr;
  if (body.string) {
    bytes = g_bytes_new(body.string->data(), body.string->size());
  } else if (body.base64) {
    gsize length = 0;
    guchar* data = g_base64_decode(body.base64->c_str(), &length);
    bytes = g_bytes_new_take(data, length);
  } else if (body.formData) {
    SoupMultipart* multipart = soup_multipart_new("multipart/form-data");
    for (const auto& field : *body.formData) {
      if (field.string) {
        soup_multipart_append_form_string(
            multipart, field.fieldName.c_str(), field.string->c_str());
      } else if (field.uri) {
        std::string error;
        GBytes* contents = readFormDataFile(*field.uri, error);
        if (contents == nullptr) {
          soup_multipart_free(multipart);
          return "Could not read " + *field.uri + ": " + error;
        }
        std::string contentType = "application/octet-stream";
        for (const auto& [name, value] : field.headers) {
          if (g_ascii_strcasecmp(name.c_str(), "content-type") == 0) {
            contentType = value;
          }
        }
        gchar* filename = g_path_get_basename(field.uri->c_str());
        soup_multipart_append_form_file(
            multipart,
            field.fieldName.c_str(),
            filename,
            contentType.c_str(),
            contents);
        g_free(filename);
        g_bytes_unref(contents);
      }
    }
    // Sets the Content-Type header, with the boundary.
    soup_multipart_to_message(
        multipart, soup_message_get_request_headers(message), &bytes);
    soup_multipart_free(multipart);
  } else if (body.blob) {
    return "Blob request bodies are not supported";
  }

  if (bytes != nullptr) {
    size = static_cast<int64_t>(g_bytes_get_size(bytes));
    // A null content type keeps the request's Content-Type header.
    soup_message_set_request_body_from_bytes(message, nullptr, bytes);
    g_bytes_unref(bytes);
  }
  return "";
}

void start(
    const RequestPtr& request,
    const std::string& method,
    const std::string& url,
    const http::Headers& headers,
    const http::Body& body,
    uint32_t timeoutMs) {
  request->message = soup_message_new(method.c_str(), url.c_str());
  if (request->message == nullptr) {
    complete(*request, "Invalid URL: " + url);
    return;
  }
  SoupMessageHeaders* requestHeaders =
      soup_message_get_request_headers(request->message);
  for (const auto& [name, value] : headers) {
    soup_message_headers_append(requestHeaders, name.c_str(), value.c_str());
  }
  if (auto error =
          setRequestBody(request->message, body, request->uploadTotal);
      !error.empty()) {
    complete(*request, error);
    return;
  }

  if (request->callbacks.onUploadProgress) {
    // The request outlives its message's signals.
    g_signal_connect(
        request->message,
        "wrote-body-data",
        G_CALLBACK(onWroteBodyData),
        request.get());
  }

  if (timeoutMs > 0) {
    request->timeoutSource = g_timeout_source_new(timeoutMs);
    g_source_set_callback(
        request->timeoutSource,
        [](gpointer data) -> gboolean {
          auto& request = *static_cast<Request*>(data);
          request.timedOut = true;
          g_cancellable_cancel(request.cancellable);
          return G_SOURCE_REMOVE;
        },
        request.get(),
        nullptr);
    g_source_attach(request->timeoutSource, g_main_context_get_thread_default());
  }

  soup_session_send_async(
      rngtk::NetworkThread::session(),
      request->message,
      G_PRIORITY_DEFAULT,
      request->cancellable,
      onSent,
      hold(request));
}

class RequestToken : public http::IRequestToken {
 public:
  explicit RequestToken(std::weak_ptr<Request> request)
      : request_(std::move(request)) {}

  void cancel() noexcept override {
    rngtk::NetworkThread::post([request = request_] {
      if (auto strongRequest = request.lock()) {
        g_cancellable_cancel(strongRequest->cancellable);
      }
    });
  }

 private:
  std::weak_ptr<Request> request_;
};

class HttpClient : public IHttpClient {
 public:
  std::unique_ptr<http::IRequestToken> sendRequest(
      http::NetworkCallbacks&& callbacks,
      const std::string& method,
      const std::string& url,
      const http::Headers& headers,
      const http::Body& body,
      uint32_t timeout,
      std::optional<std::string> /*loggingId*/) override {
    auto request = std::make_shared<Request>(std::move(callbacks));
    auto token = std::make_unique<RequestToken>(request);
    // Only the network thread owns the request, so it is freed there.
    rngtk::NetworkThread::post(
        [request = std::move(request), method, url, headers, body, timeout] {
          start(request, method, url, headers, body, timeout);
        });
    return token;
  }
};

} // namespace

HttpClientFactory getHttpClientFactory() {
  return [] { return std::make_unique<HttpClient>(); };
}

} // namespace facebook::react
