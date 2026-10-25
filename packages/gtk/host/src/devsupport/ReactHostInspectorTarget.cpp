#include "devsupport/ReactHostInspectorTarget.h"

#include "MainThread.h"

#include <cxxreact/ReactNativeVersion.h>
#include <jsinspector-modern/InspectorInterfaces.h>

#include <memory>

namespace rngtk {

using namespace facebook::react::jsinspector_modern;

namespace {

constexpr gsize kChunkSize = 64 * 1024;

// A network resource DevTools loads: each chunk of its body goes to DevTools
// as it arrives, as iOS's RCTInspectorNetworkHelper sends it.
struct ResourceLoad {
  ~ResourceLoad() {
    g_clear_object(&stream);
    g_object_unref(message);
    g_object_unref(cancellable);
  }

  ScopedExecutor<NetworkRequestListener> executor;
  std::string url;
  SoupMessage* message;
  GCancellable* cancellable;
  GInputStream* stream{nullptr};
};

// Ends `load`, with `error` unless the target went.
void fail(std::unique_ptr<ResourceLoad> load, GError* error) {
  if (!g_error_matches(error, G_IO_ERROR, G_IO_ERROR_CANCELLED)) {
    load->executor([message = "Could not load " + load->url + ": " +
                        error->message](NetworkRequestListener& listener) {
      listener.onError(message);
    });
  }
  g_error_free(error);
}

void readChunk(std::unique_ptr<ResourceLoad> load);

void onChunkRead(GObject* stream, GAsyncResult* result, gpointer data) {
  std::unique_ptr<ResourceLoad> load{static_cast<ResourceLoad*>(data)};
  GError* error = nullptr;
  GBytes* chunk =
      g_input_stream_read_bytes_finish(G_INPUT_STREAM(stream), result, &error);
  if (chunk == nullptr) {
    fail(std::move(load), error);
    return;
  }
  gsize size = 0;
  const auto* bytes = static_cast<const char*>(g_bytes_get_data(chunk, &size));
  if (size == 0) {
    load->executor(
        [](NetworkRequestListener& listener) { listener.onCompletion(); });
  } else {
    load->executor(
        [data = std::string(bytes, size)](NetworkRequestListener& listener) {
          listener.onData(data);
        });
    readChunk(std::move(load));
  }
  g_bytes_unref(chunk);
}

void readChunk(std::unique_ptr<ResourceLoad> load) {
  auto* stream = load->stream;
  auto* cancellable = load->cancellable;
  g_input_stream_read_bytes_async(
      stream,
      kChunkSize,
      G_PRIORITY_DEFAULT,
      cancellable,
      onChunkRead,
      load.release());
}

void onSent(GObject* session, GAsyncResult* result, gpointer data) {
  std::unique_ptr<ResourceLoad> load{static_cast<ResourceLoad*>(data)};
  GError* error = nullptr;
  load->stream =
      soup_session_send_finish(SOUP_SESSION(session), result, &error);
  if (load->stream == nullptr) {
    fail(std::move(load), error);
    return;
  }
  Headers headers;
  soup_message_headers_foreach(
      soup_message_get_response_headers(load->message),
      [](const char* name, const char* value, gpointer headers) {
        (*static_cast<Headers*>(headers))[name] = value;
      },
      &headers);
  load->executor(
      [status = soup_message_get_status(load->message),
       headers = std::move(headers)](NetworkRequestListener& listener) {
        listener.onHeaders(status, headers);
      });
  readChunk(std::move(load));
}

std::string reactNativeVersion() {
  const auto& version = facebook::react::ReactNativeVersion;
  auto result = std::to_string(version.Major) + "." +
      std::to_string(version.Minor) + "." + std::to_string(version.Patch);
  if (!version.Prerelease.empty()) {
    result += "-" + std::string(version.Prerelease);
  }
  return result;
}

} // namespace

ReactHostInspectorTarget::ReactHostInspectorTarget(
    std::string appName,
    std::string title,
    std::shared_ptr<DevUI> devUI,
    std::function<void()> reload)
    : appName_(std::move(appName)),
      title_(std::move(title)),
      devUI_(std::move(devUI)),
      reload_(std::move(reload)),
      session_(soup_session_new()),
      cancellable_(g_cancellable_new()),
      target_(
          HostTarget::create(
              *this,
              [](std::function<void()>&& callback) {
                runOnMainThread(std::move(callback));
              })),
      pageId_(
          getInspectorInstance().addPage(
              "React Native Bridgeless",
              /*vm=*/"",
              [weakTarget = std::weak_ptr(target_)](
                  std::unique_ptr<IRemoteConnection> remote)
                  -> std::unique_ptr<ILocalConnection> {
                if (auto target = weakTarget.lock()) {
                  return target->connect(std::move(remote));
                }
                // The target is going: rejects the connection.
                return nullptr;
              },
              {.nativePageReloads = true})) {}

ReactHostInspectorTarget::~ReactHostInspectorTarget() {
  // Ends the page's sessions.
  getInspectorInstance().removePage(pageId_);
  target_.reset();
  g_cancellable_cancel(cancellable_);
  g_object_unref(cancellable_);
  g_object_unref(session_);
}

HostTargetMetadata ReactHostInspectorTarget::getMetadata() {
  return {
      .appDisplayName = title_,
      .appIdentifier = appName_,
      .deviceName = g_get_host_name(),
      .integrationName = "GTK Bridgeless (ReactHost)",
      .platform = "gtk",
      .reactNativeVersion = reactNativeVersion(),
  };
}

void ReactHostInspectorTarget::onReload(const PageReloadRequest& /*request*/) {
  reload_();
}

void ReactHostInspectorTarget::onSetPausedInDebuggerMessage(
    const OverlaySetPausedInDebuggerMessageRequest& request) {
  if (!devUI_) {
    return;
  }
  if (!request.message) {
    devUI_->hideDebuggerOverlay();
    return;
  }
  devUI_->showDebuggerOverlay([weakTarget = std::weak_ptr(target_)] {
    if (auto target = weakTarget.lock()) {
      target->sendCommand(HostCommand::DebuggerResume);
    }
  });
}

void ReactHostInspectorTarget::loadNetworkResource(
    const LoadNetworkResourceRequest& params,
    ScopedExecutor<NetworkRequestListener> executor) {
  SoupMessage* message = soup_message_new("GET", params.url.c_str());
  if (message == nullptr) {
    executor([message = "Invalid URL: " +
                  params.url](NetworkRequestListener& listener) {
      listener.onError(message);
    });
    return;
  }
  soup_session_send_async(
      session_,
      message,
      G_PRIORITY_DEFAULT,
      cancellable_,
      onSent,
      new ResourceLoad{
          .executor = std::move(executor),
          .url = params.url,
          .message = message,
          .cancellable = G_CANCELLABLE(g_object_ref(cancellable_))});
}

} // namespace rngtk
