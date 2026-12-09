#include "network/NetworkingModule.h"

#include "blob/BlobData.h"
#include "modules/DeviceEvents.h"
#include "network/Bytes.h"
#include "network/ContentType.h"
#include "network/HttpRequest.h"
#include "network/InspectorHeaders.h"
#include "network/LocalResources.h"
#include "network/NetworkThread.h"
#include "network/TextDecoder.h"

#include <react/networking/NetworkReporter.h>

#include <algorithm>
#include <optional>
#include <unordered_map>
#include <vector>

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

// How often progress events go out at most, as Android sends them.
constexpr gint64 kProgressIntervalUs = 100 * 1000;

struct FormPart {
  HttpHeaders headers;
  // The part's text, or the URI of the file it sends.
  std::optional<std::string> string;
  std::string uri;
};

// A request's body as JavaScript gives it: one of these, or none.
struct RequestBody {
  std::optional<std::string> string;
  std::optional<std::string> base64;
  std::optional<std::string> uri;
  std::optional<std::vector<FormPart>> formData;
  std::optional<BlobData> blob;
};

struct RequestSpec {
  std::string method;
  std::string url;
  HttpHeaders headers;
  RequestBody body;
  std::string responseType;
  bool incrementalUpdates;
  guint timeoutMs;
  bool withCredentials;
  // The request's ID in DevTools' Network panel, which JavaScript gives with
  // the stack that sent it.
  std::string devToolsRequestId;
};

// The body's bytes, as the request sends them.
struct BuiltBody {
  ~BuiltBody() {
    g_clear_pointer(&bytes, g_bytes_unref);
  }

  GBytes* bytes{nullptr};
  // Empty to keep the request's own.
  std::string contentType;
  std::string error;
};

std::optional<std::string>
optionalString(jsi::Runtime& rt, const jsi::Object& object, const char* name) {
  auto value = object.getProperty(rt, name);
  if (!value.isString()) {
    return std::nullopt;
  }
  return value.getString(rt).utf8(rt);
}

// [[name, value], ...], as RCTNetworking.android.js gives headers.
HttpHeaders headersFromJs(jsi::Runtime& rt, const jsi::Array& array) {
  HttpHeaders headers;
  for (size_t i = 0; i < array.size(rt); i++) {
    auto pair = array.getValueAtIndex(rt, i).asObject(rt).asArray(rt);
    headers.emplace_back(
        pair.getValueAtIndex(rt, 0).toString(rt).utf8(rt),
        pair.getValueAtIndex(rt, 1).toString(rt).utf8(rt));
  }
  return headers;
}

RequestBody bodyFromJs(jsi::Runtime& rt, const jsi::Object& data) {
  RequestBody body{
      .string = optionalString(rt, data, "string"),
      .base64 = optionalString(rt, data, "base64"),
      .uri = optionalString(rt, data, "uri")};
  auto formData = data.getProperty(rt, "formData");
  if (formData.isObject()) {
    auto parts = formData.asObject(rt).asArray(rt);
    body.formData.emplace();
    for (size_t i = 0; i < parts.size(rt); i++) {
      auto part = parts.getValueAtIndex(rt, i).asObject(rt);
      body.formData->push_back(
          FormPart{
              .headers = headersFromJs(
                  rt, part.getPropertyAsObject(rt, "headers").asArray(rt)),
              .string = optionalString(rt, part, "string"),
              .uri = optionalString(rt, part, "uri").value_or("")});
    }
  }
  auto blob = data.getProperty(rt, "blob");
  if (blob.isObject()) {
    body.blob = BlobData::fromJs(rt, blob.asObject(rt));
  }
  return body;
}

bool hasHeader(const HttpHeaders& headers, const char* name) {
  for (const auto& [headerName, value] : headers) {
    if (g_ascii_strcasecmp(headerName.c_str(), name) == 0) {
      return true;
    }
  }
  return false;
}

std::string headerValue(const HttpHeaders& headers, const char* name) {
  for (const auto& [headerName, value] : headers) {
    if (g_ascii_strcasecmp(headerName.c_str(), name) == 0) {
      return value;
    }
  }
  return "";
}

// Whether building the body reads files, which blocks.
bool readsFiles(const RequestBody& body) {
  if (body.uri) {
    return true;
  }
  if (body.formData) {
    for (const auto& part : *body.formData) {
      if (!part.string) {
        return true;
      }
    }
  }
  return false;
}

// Builds the body JavaScript gives, reading its files, as Android's
// NetworkingModule does. A string goes out as text/plain without a
// Content-Type, as XMLHttpRequest sends it, a Blob as its type, and form data
// as multipart/form-data, with the boundary, whatever Content-Type JavaScript
// set.
void buildBody(const RequestBody& body, BlobStore& blobs, BuiltBody& built) {
  if (body.blob) {
    built.bytes = body.blob->bytes(blobs);
    built.contentType = body.blob->type;
    if (built.bytes == nullptr) {
      built.error = "The Blob was released";
    }
  } else if (body.string) {
    built.bytes = g_bytes_new(body.string->data(), body.string->size());
    built.contentType = "text/plain;charset=UTF-8";
  } else if (body.base64) {
    gsize length = 0;
    guchar* data = g_base64_decode(body.base64->c_str(), &length);
    built.bytes = g_bytes_new_take(data, length);
  } else if (body.uri) {
    built.bytes = readLocalResource(*body.uri, built.contentType, built.error);
  } else if (body.formData) {
    g_autoptr(SoupMultipart) multipart =
        soup_multipart_new("multipart/form-data");
    for (const auto& part : *body.formData) {
      g_autoptr(GBytes) partBody = nullptr;
      if (part.string) {
        partBody = g_bytes_new(part.string->data(), part.string->size());
      } else {
        std::string contentType;
        partBody = readLocalResource(part.uri, contentType, built.error);
        if (partBody == nullptr) {
          built.error = "Could not read " + part.uri + ": " + built.error;
          return;
        }
      }
      g_autoptr(SoupMessageHeaders) partHeaders =
          soup_message_headers_new(SOUP_MESSAGE_HEADERS_MULTIPART);
      for (const auto& [name, value] : part.headers) {
        soup_message_headers_append(partHeaders, name.c_str(), value.c_str());
      }
      soup_multipart_append_part(multipart, partHeaders, partBody);
    }
    g_autoptr(SoupMessageHeaders) headers =
        soup_message_headers_new(SOUP_MESSAGE_HEADERS_REQUEST);
    soup_multipart_to_message(multipart, headers, &built.bytes);
    // With the boundary.
    built.contentType = soup_message_headers_get_one(headers, "Content-Type");
  }
}

// Response headers as XMLHttpRequest takes them: an object, with the values
// of a repeated header joined, as Android joins them.
jsi::Object headersToJs(jsi::Runtime& rt, const HttpHeaders& headers) {
  HttpHeaders joined;
  for (const auto& [name, value] : headers) {
    auto existing =
        std::find_if(joined.begin(), joined.end(), [&name](const auto& header) {
          return g_ascii_strcasecmp(header.first.c_str(), name.c_str()) == 0;
        });
    if (existing != joined.end()) {
      existing->second += ", " + value;
    } else {
      joined.emplace_back(name, value);
    }
  }
  jsi::Object object(rt);
  for (const auto& [name, value] : joined) {
    object.setProperty(
        rt, name.c_str(), jsi::String::createFromUtf8(rt, value));
  }
  return object;
}

} // namespace

// The module's requests, on the network thread, where all of this runs but
// the constructor. It emits the module's events with its call invoker.
class NetworkRequests : public std::enable_shared_from_this<NetworkRequests> {
 public:
  NetworkRequests(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs)
      : jsInvoker_(std::move(jsInvoker)), blobs_(std::move(blobs)) {}

  void send(int id, std::shared_ptr<RequestSpec> spec);
  // Ends the request without an event, as JavaScript asked.
  void abort(int id);
  // Ends every request without an event, as the module goes.
  void stop();

 private:
  struct Transfer {
    int id;
    std::string responseType;
    bool incrementalUpdates;
    // Its ID in DevTools' Network panel, which shows HTTP requests, as
    // Android's does. Empty for the others.
    std::string devToolsRequestId;
    // The text that went out as it arrived, while DevTools inspects the
    // network, for the panel's preview.
    std::string inspectedText;
    std::shared_ptr<HttpRequest> http;
    std::unique_ptr<TextDecoder> decoder;
    std::string contentType;
    // The body, unless it goes out as text as it arrives.
    std::string body;
    int64_t received{0};
    int64_t total{-1};
    gint64 lastProgress{0};
    gint64 lastUpload{0};
  };

  // The request's transfer, if it is still going.
  std::shared_ptr<Transfer> current(int id) const;
  void sendHttp(
      const std::shared_ptr<Transfer>& transfer,
      const RequestSpec& spec,
      const BuiltBody& body);
  void sendLocal(const std::shared_ptr<Transfer>& transfer, std::string url);
  // Ends the request with what it reads here, as a response would give it.
  void respondLocally(
      Transfer& transfer,
      const std::string& url,
      GBytes* bytes,
      const std::string& contentType);
  void uploaded(Transfer& transfer, int64_t sent, int64_t total);
  void responded(Transfer& transfer, const HttpRequest::Response& response);
  void received(Transfer& transfer, const char* data, size_t size);
  void complete(int id, const std::string& error, bool timedOut);
  // Tells DevTools how an HTTP request ended, with its response's body.
  void report(Transfer& transfer, const std::string& error);
  void emit(std::string eventName, DeviceEventArgs argFactory);

  std::shared_ptr<CallInvoker> jsInvoker_;
  std::shared_ptr<BlobStore> blobs_;
  std::unordered_map<int, std::shared_ptr<Transfer>> transfers_;
  bool stopped_{false};
};

std::shared_ptr<NetworkRequests::Transfer> NetworkRequests::current(
    int id) const {
  auto entry = transfers_.find(id);
  return entry != transfers_.end() ? entry->second : nullptr;
}

void NetworkRequests::send(int id, std::shared_ptr<RequestSpec> spec) {
  if (stopped_) {
    return;
  }
  auto transfer = std::make_shared<Transfer>(Transfer{
      .id = id,
      .responseType = spec->responseType,
      .incrementalUpdates = spec->incrementalUpdates});
  transfers_[id] = transfer;
  // A Blob, by the URL URL.createObjectURL gives it.
  if (spec->url.starts_with("blob:")) {
    g_autoptr(GBytes) bytes = blobs_->get(spec->url);
    if (bytes == nullptr) {
      complete(id, "The Blob was released", false);
      return;
    }
    respondLocally(*transfer, spec->url, bytes, "");
    return;
  }
  if (isLocalResource(spec->url)) {
    sendLocal(transfer, spec->url);
    return;
  }
  // GET and HEAD send no body, as Android's.
  const bool sendsBody = g_ascii_strcasecmp(spec->method.c_str(), "GET") != 0 &&
      g_ascii_strcasecmp(spec->method.c_str(), "HEAD") != 0;
  auto body = std::make_shared<BuiltBody>();
  if (!sendsBody) {
    sendHttp(transfer, *spec, *body);
  } else if (!readsFiles(spec->body)) {
    buildBody(spec->body, *blobs_, *body);
    sendHttp(transfer, *spec, *body);
  } else {
    NetworkThread::runBlocking(
        [spec, body, blobs = blobs_] { buildBody(spec->body, *blobs, *body); },
        [weakThis = weak_from_this(),
         weakTransfer = std::weak_ptr(transfer),
         spec,
         body] {
          auto strongThis = weakThis.lock();
          auto transfer = weakTransfer.lock();
          if (strongThis && transfer && strongThis->current(transfer->id)) {
            strongThis->sendHttp(transfer, *spec, *body);
          }
        });
  }
}

void NetworkRequests::sendHttp(
    const std::shared_ptr<Transfer>& transfer,
    const RequestSpec& spec,
    const BuiltBody& body) {
  if (!body.error.empty()) {
    complete(transfer->id, body.error, false);
    return;
  }
  SoupMessage* message =
      soup_message_new(spec.method.c_str(), spec.url.c_str());
  if (message == nullptr) {
    complete(transfer->id, "Invalid URL: " + spec.url, false);
    return;
  }
  SoupMessageHeaders* headers = soup_message_get_request_headers(message);
  for (const auto& [name, value] : spec.headers) {
    soup_message_headers_append(headers, name.c_str(), value.c_str());
  }
  if (body.bytes != nullptr) {
    if (spec.body.formData) {
      soup_message_headers_replace(
          headers, "Content-Type", body.contentType.c_str());
    } else if (
        !hasHeader(spec.headers, "Content-Type") && !body.contentType.empty()) {
      soup_message_headers_append(
          headers, "Content-Type", body.contentType.c_str());
    }
    // A null content type keeps the request's Content-Type.
    soup_message_set_request_body_from_bytes(message, nullptr, body.bytes);
  }
  if (!spec.withCredentials) {
    soup_message_disable_feature(message, SOUP_TYPE_COOKIE_JAR);
  }

  g_autofree gchar* uuid = g_uuid_string_random();
  transfer->devToolsRequestId =
      spec.devToolsRequestId.empty() ? uuid : spec.devToolsRequestId;
  auto& reporter = NetworkReporter::getInstance();
  const gsize bodySize =
      body.bytes != nullptr ? g_bytes_get_size(body.bytes) : 0;
  reporter.reportRequestStart(
      transfer->devToolsRequestId,
      RequestInfo{
          .url = spec.url,
          .httpMethod = spec.method,
          .headers = inspectorHeaders(headers),
          // Text bodies, which the panel previews.
          .httpBody =
              reporter.isDebuggingEnabled() ? spec.body.string : std::nullopt},
      static_cast<int>(bodySize),
      std::nullopt);
  reporter.reportConnectionTiming(
      transfer->devToolsRequestId, inspectorHeaders(headers));

  const int id = transfer->id;
  const auto weakThis = weak_from_this();
  const auto weakTransfer = std::weak_ptr(transfer);
  transfer->http = HttpRequest::send(
      message,
      spec.timeoutMs,
      HttpRequest::Callbacks{
          .onUploadProgress =
              [weakThis, weakTransfer](int64_t sent, int64_t total) {
                auto strongThis = weakThis.lock();
                if (auto transfer = weakTransfer.lock();
                    strongThis && transfer) {
                  strongThis->uploaded(*transfer, sent, total);
                }
              },
          .onResponse =
              [weakThis, weakTransfer](const HttpRequest::Response& response) {
                auto strongThis = weakThis.lock();
                if (auto transfer = weakTransfer.lock();
                    strongThis && transfer) {
                  strongThis->responded(*transfer, response);
                }
              },
          .onData =
              [weakThis, weakTransfer](const char* data, size_t size) {
                auto strongThis = weakThis.lock();
                if (auto transfer = weakTransfer.lock();
                    strongThis && transfer) {
                  strongThis->received(*transfer, data, size);
                }
              },
          .onComplete =
              [weakThis, id](const std::string& error, bool timedOut) {
                if (auto strongThis = weakThis.lock()) {
                  strongThis->complete(id, error, timedOut);
                }
              }});
}

// A file or data URI's contents, as a response would give them.
void NetworkRequests::sendLocal(
    const std::shared_ptr<Transfer>& transfer,
    std::string url) {
  struct Result {
    ~Result() {
      g_clear_pointer(&bytes, g_bytes_unref);
    }
    GBytes* bytes{nullptr};
    std::string contentType;
    std::string error;
  };
  auto result = std::make_shared<Result>();
  NetworkThread::runBlocking(
      [url, result] {
        result->bytes =
            readLocalResource(url, result->contentType, result->error);
      },
      [weakThis = weak_from_this(),
       weakTransfer = std::weak_ptr(transfer),
       url,
       result] {
        auto strongThis = weakThis.lock();
        auto transfer = weakTransfer.lock();
        if (!strongThis || !transfer || !strongThis->current(transfer->id)) {
          return;
        }
        if (result->bytes == nullptr) {
          strongThis->complete(transfer->id, result->error, false);
          return;
        }
        strongThis->respondLocally(
            *transfer, url, result->bytes, result->contentType);
      });
}

void NetworkRequests::respondLocally(
    Transfer& transfer,
    const std::string& url,
    GBytes* bytes,
    const std::string& contentType) {
  gsize size = 0;
  const auto* data = static_cast<const char*>(g_bytes_get_data(bytes, &size));
  HttpHeaders headers;
  if (!contentType.empty()) {
    headers.emplace_back("Content-Type", contentType);
  }
  responded(
      transfer,
      HttpRequest::Response{
          .status = 200,
          .url = url,
          .headers = std::move(headers),
          .contentLength = static_cast<int64_t>(size)});
  received(transfer, data, size);
  complete(transfer.id, "", false);
}

void NetworkRequests::uploaded(
    Transfer& transfer,
    int64_t sent,
    int64_t total) {
  const gint64 now = g_get_monotonic_time();
  if (sent < total && now - transfer.lastUpload < kProgressIntervalUs) {
    return;
  }
  transfer.lastUpload = now;
  emit(
      "didSendNetworkData",
      [id = transfer.id, sent, total](
          jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        args.emplace_back(
            jsi::Array::createWithElements(
                rt,
                static_cast<double>(id),
                static_cast<double>(sent),
                static_cast<double>(total)));
      });
}

void NetworkRequests::responded(
    Transfer& transfer,
    const HttpRequest::Response& response) {
  transfer.total = response.contentLength;
  transfer.contentType = headerValue(response.headers, "Content-Type");
  if (!transfer.devToolsRequestId.empty()) {
    NetworkReporter::getInstance().reportResponseStart(
        transfer.devToolsRequestId,
        ResponseInfo{
            .url = response.url,
            .statusCode = static_cast<uint16_t>(response.status),
            .headers = inspectorHeaders(response.headers)},
        static_cast<int>(response.contentLength));
  }
  if (transfer.responseType == "text") {
    transfer.decoder =
        std::make_unique<TextDecoder>(charsetOf(transfer.contentType));
  }
  emit(
      "didReceiveNetworkResponse",
      [id = transfer.id, response](
          jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        jsi::Array event(rt, 4);
        event.setValueAtIndex(rt, 0, static_cast<double>(id));
        event.setValueAtIndex(rt, 1, static_cast<double>(response.status));
        event.setValueAtIndex(rt, 2, headersToJs(rt, response.headers));
        event.setValueAtIndex(
            rt, 3, jsi::String::createFromUtf8(rt, response.url));
        args.emplace_back(std::move(event));
      });
}

void NetworkRequests::received(
    Transfer& transfer,
    const char* data,
    size_t size) {
  transfer.received += static_cast<int64_t>(size);
  if (!transfer.devToolsRequestId.empty()) {
    NetworkReporter::getInstance().reportDataReceived(
        transfer.devToolsRequestId, static_cast<int>(size), std::nullopt);
  }
  // Text that goes out as it arrives, as Android's readWithProgress sends it.
  if (transfer.decoder && transfer.incrementalUpdates) {
    std::string text = transfer.decoder->decode(data, size, false);
    if (!transfer.devToolsRequestId.empty() &&
        NetworkReporter::getInstance().isDebuggingEnabled()) {
      transfer.inspectedText += text;
    }
    emit(
        "didReceiveNetworkIncrementalData",
        [id = transfer.id,
         text = std::move(text),
         received = transfer.received,
         total = transfer.total](
            jsi::Runtime& rt, std::vector<jsi::Value>& args) {
          args.emplace_back(
              jsi::Array::createWithElements(
                  rt,
                  static_cast<double>(id),
                  jsi::String::createFromUtf8(rt, text),
                  static_cast<double>(received),
                  static_cast<double>(total)));
        });
    return;
  }
  transfer.body.append(data, size);
  if (!transfer.incrementalUpdates) {
    return;
  }
  const gint64 now = g_get_monotonic_time();
  if (now - transfer.lastProgress < kProgressIntervalUs) {
    return;
  }
  transfer.lastProgress = now;
  emit(
      "didReceiveNetworkDataProgress",
      [id = transfer.id, received = transfer.received, total = transfer.total](
          jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        args.emplace_back(
            jsi::Array::createWithElements(
                rt,
                static_cast<double>(id),
                static_cast<double>(received),
                static_cast<double>(total)));
      });
}

void NetworkRequests::complete(
    int id,
    const std::string& error,
    bool timedOut) {
  auto transfer = current(id);
  if (!transfer) {
    return;
  }
  transfers_.erase(id);
  report(*transfer, error);
  const bool streamsText = transfer->decoder && transfer->incrementalUpdates;
  if (error.empty() && transfer->responseType == "blob") {
    // A Blob, as fetch's responses are, with the response's media type.
    g_autoptr(GBytes) bytes = takeBytes(std::move(transfer->body));
    emit(
        "didReceiveNetworkData",
        [id,
         blobId = blobs_->add(bytes),
         size = g_bytes_get_size(bytes),
         type = mediaTypeOf(transfer->contentType)](
            jsi::Runtime& rt, std::vector<jsi::Value>& args) {
          jsi::Object blob(rt);
          blob.setProperty(
              rt, "blobId", jsi::String::createFromUtf8(rt, blobId));
          blob.setProperty(rt, "offset", 0);
          blob.setProperty(rt, "size", static_cast<double>(size));
          blob.setProperty(rt, "type", jsi::String::createFromUtf8(rt, type));
          jsi::Array event(rt, 2);
          event.setValueAtIndex(rt, 0, static_cast<double>(id));
          event.setValueAtIndex(rt, 1, std::move(blob));
          args.emplace_back(std::move(event));
        });
  } else if (error.empty() && !streamsText) {
    std::string response;
    if (transfer->decoder) {
      response = transfer->decoder->decode(
          transfer->body.data(), transfer->body.size(), true);
    } else if (transfer->responseType == "base64") {
      g_autofree gchar* encoded = g_base64_encode(
          reinterpret_cast<const guchar*>(transfer->body.data()),
          transfer->body.size());
      response = encoded;
    }
    emit(
        "didReceiveNetworkData",
        [id, response = std::move(response)](
            jsi::Runtime& rt, std::vector<jsi::Value>& args) {
          args.emplace_back(
              jsi::Array::createWithElements(
                  rt,
                  static_cast<double>(id),
                  jsi::String::createFromUtf8(rt, response)));
        });
  } else if (error.empty()) {
    // A character the last chunk split.
    std::string rest = transfer->decoder->decode(nullptr, 0, true);
    if (!rest.empty()) {
      emit(
          "didReceiveNetworkIncrementalData",
          [id, rest = std::move(rest), received = transfer->received](
              jsi::Runtime& rt, std::vector<jsi::Value>& args) {
            args.emplace_back(
                jsi::Array::createWithElements(
                    rt,
                    static_cast<double>(id),
                    jsi::String::createFromUtf8(rt, rest),
                    static_cast<double>(received),
                    static_cast<double>(received)));
          });
    }
  }
  emit(
      "didCompleteNetworkResponse",
      [id, error, timedOut](jsi::Runtime& rt, std::vector<jsi::Value>& args) {
        if (error.empty()) {
          args.emplace_back(
              jsi::Array::createWithElements(rt, static_cast<double>(id)));
        } else {
          args.emplace_back(
              jsi::Array::createWithElements(
                  rt,
                  static_cast<double>(id),
                  jsi::String::createFromUtf8(rt, error),
                  timedOut));
        }
      });
}

void NetworkRequests::report(Transfer& transfer, const std::string& error) {
  if (transfer.devToolsRequestId.empty()) {
    return;
  }
  auto& reporter = NetworkReporter::getInstance();
  if (!error.empty()) {
    reporter.reportRequestFailed(transfer.devToolsRequestId, false);
    return;
  }
  reporter.reportResponseEnd(
      transfer.devToolsRequestId, static_cast<int>(transfer.received));
  if (!reporter.isDebuggingEnabled()) {
    return;
  }
  if (transfer.decoder && transfer.incrementalUpdates) {
    reporter.storeResponseBody(
        transfer.devToolsRequestId, transfer.inspectedText, false);
  } else if (transfer.decoder) {
    TextDecoder decoder(charsetOf(transfer.contentType));
    reporter.storeResponseBody(
        transfer.devToolsRequestId,
        decoder.decode(transfer.body.data(), transfer.body.size(), true),
        false);
  } else {
    g_autofree gchar* encoded = g_base64_encode(
        reinterpret_cast<const guchar*>(transfer.body.data()),
        transfer.body.size());
    reporter.storeResponseBody(transfer.devToolsRequestId, encoded, true);
  }
}

void NetworkRequests::abort(int id) {
  if (auto transfer = current(id)) {
    transfers_.erase(id);
    if (!transfer->devToolsRequestId.empty()) {
      NetworkReporter::getInstance().reportRequestFailed(
          transfer->devToolsRequestId, true);
    }
    if (transfer->http) {
      transfer->http->cancel();
    }
  }
}

void NetworkRequests::stop() {
  stopped_ = true;
  for (const auto& [id, transfer] : transfers_) {
    if (transfer->http) {
      transfer->http->cancel();
    }
  }
  transfers_.clear();
}

void NetworkRequests::emit(std::string eventName, DeviceEventArgs argFactory) {
  if (!stopped_) {
    emitDeviceEvent(jsInvoker_, std::move(eventName), std::move(argFactory));
  }
}

NetworkingModule::NetworkingModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<BlobStore> blobs)
    : NativeNetworkingAndroidCxxSpec(jsInvoker),
      requests_(
          std::make_shared<NetworkRequests>(
              std::move(jsInvoker),
              std::move(blobs))) {}

NetworkingModule::~NetworkingModule() {
  NetworkThread::post([requests = requests_] { requests->stop(); });
}

void NetworkingModule::sendRequest(
    jsi::Runtime& rt,
    std::string method,
    std::string url,
    double requestId,
    jsi::Array headers,
    jsi::Object data,
    std::string responseType,
    bool useIncrementalUpdates,
    double timeout,
    bool withCredentials) {
  auto spec = std::make_shared<RequestSpec>(RequestSpec{
      .method = std::move(method),
      .url = std::move(url),
      .headers = headersFromJs(rt, headers),
      .body = bodyFromJs(rt, data),
      .responseType = std::move(responseType),
      .incrementalUpdates = useIncrementalUpdates,
      .timeoutMs = static_cast<guint>(timeout),
      .withCredentials = withCredentials,
      .devToolsRequestId =
          optionalString(rt, data, "devToolsRequestId").value_or("")});
  NetworkThread::post([requests = requests_,
                       id = static_cast<int>(requestId),
                       spec] { requests->send(id, spec); });
}

void NetworkingModule::abortRequest(jsi::Runtime& /*rt*/, double requestId) {
  NetworkThread::post([requests = requests_, id = static_cast<int>(requestId)] {
    requests->abort(id);
  });
}

// Says whether there were cookies to clear, as Android's says.
void NetworkingModule::clearCookies(
    jsi::Runtime& /*rt*/,
    AsyncCallback<bool> callback) {
  NetworkThread::post([callback = std::move(callback)]() mutable {
    auto* jar = SOUP_COOKIE_JAR(soup_session_get_feature(
        NetworkThread::session(), SOUP_TYPE_COOKIE_JAR));
    GSList* cookies =
        jar != nullptr ? soup_cookie_jar_all_cookies(jar) : nullptr;
    for (GSList* cookie = cookies; cookie != nullptr; cookie = cookie->next) {
      soup_cookie_jar_delete_cookie(
          jar, static_cast<SoupCookie*>(cookie->data));
    }
    callback(cookies != nullptr);
    g_slist_free_full(
        cookies, reinterpret_cast<GDestroyNotify>(soup_cookie_free));
  });
}

} // namespace rngtk
