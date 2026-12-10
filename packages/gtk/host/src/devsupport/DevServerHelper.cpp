#include "devsupport/DevServerHelper.h"

#include <rngtk/GRef.h>
#include "devsupport/InspectorPackagerConnectionDelegate.h"

#include <glog/logging.h>
#include <jsinspector-modern/InspectorFlags.h>

#include <memory>

namespace rngtk {

using facebook::react::jsinspector_modern::InspectorPackagerConnection;

namespace {

// The platform Metro bundles the app for.
constexpr const char* kPlatform = "gtk";

std::string escape(const std::string& value) {
  g_autofree gchar* escaped =
      g_uri_escape_string(value.c_str(), nullptr, FALSE);
  return escaped;
}

struct BundleDownload {
  std::function<void(std::optional<std::string>)> done;
  GObjectRef<SoupMessage> message;
};

void onBundleDownloaded(GObject* session, GAsyncResult* result, gpointer data) {
  std::unique_ptr<BundleDownload> download{static_cast<BundleDownload*>(data)};
  g_autoptr(GError) error = nullptr;
  g_autoptr(GBytes) body =
      soup_session_send_and_read_finish(SOUP_SESSION(session), result, &error);
  const auto status = soup_message_get_status(download->message.get());
  // Cancelled: the helper is gone, or a newer download replaced this one.
  if (g_error_matches(error, G_IO_ERROR, G_IO_ERROR_CANCELLED)) {
    return;
  }
  std::optional<std::string> script;
  if (error != nullptr) {
    LOG(WARNING) << "Could not download the bundle from Metro: "
                 << error->message;
  } else if (status != SOUP_STATUS_OK) {
    LOG(WARNING) << "Metro answered the bundle request with status " << status;
  } else {
    gsize size = 0;
    const auto* bytes = static_cast<const char*>(g_bytes_get_data(body, &size));
    script.emplace(bytes, size);
  }
  download->done(std::move(script));
}

} // namespace

DevServerHelper::DevServerHelper(
    DevServer server,
    std::string appName,
    std::string deviceName,
    std::string entry)
    : server_(std::move(server)),
      appName_(std::move(appName)),
      deviceName_(std::move(deviceName)),
      entry_(std::move(entry)),
      session_(soup_session_new()) {
  g_autofree gchar* deviceId = g_compute_checksum_for_string(
      G_CHECKSUM_SHA256, (deviceName_ + "-" + appName_).c_str(), -1);
  deviceId_ = deviceId;
}

DevServerHelper::~DevServerHelper() {
  if (inspectorConnection_) {
    inspectorConnection_->closeQuietly();
  }
  if (download_ != nullptr) {
    g_cancellable_cancel(download_);
    g_clear_object(&download_);
  }
  g_clear_object(&session_);
}

std::string DevServerHelper::bundleUrl() const {
  return "http://" + server_.host + ":" + std::to_string(server_.port) + "/" +
      entry_ + ".bundle?platform=" + kPlatform +
      "&dev=true&lazy=true&minify=false&app=" + escape(appName_) +
      "&modulesOnly=false&runModule=true&inlineSourceMap=false"
      "&excludeSource=true&sourcePaths=url-server";
}

std::string DevServerHelper::packagerConnectionUrl() const {
  return "ws://" + server_.host + ":" + std::to_string(server_.port) +
      "/message";
}

std::string DevServerHelper::inspectorUrl() const {
  const bool isProfilingBuild =
      facebook::react::jsinspector_modern::InspectorFlags::getInstance()
          .getIsProfilingBuild();
  return "ws://" + server_.host + ":" + std::to_string(server_.port) +
      "/inspector/device?name=" + escape(deviceName_) +
      "&app=" + escape(appName_) + "&device=" + deviceId_ +
      "&profiling=" + (isProfilingBuild ? "true" : "false");
}

folly::dynamic DevServerHelper::hmrClientSetupArguments(bool enabled) const {
  return folly::dynamic::array(
      kPlatform, entry_, server_.host, server_.port, enabled);
}

void DevServerHelper::downloadBundle(
    std::function<void(std::optional<std::string>)> done) {
  if (download_ != nullptr) {
    g_cancellable_cancel(download_);
    g_clear_object(&download_);
  }
  download_ = g_cancellable_new();
  const auto url = bundleUrl();
  SoupMessage* message = soup_message_new("GET", url.c_str());
  if (message == nullptr) {
    LOG(WARNING) << "Metro's address gives no valid bundle URL: " << url;
    done(std::nullopt);
    return;
  }
  soup_session_send_and_read_async(
      session_,
      message,
      G_PRIORITY_DEFAULT,
      download_,
      onBundleDownloaded,
      new BundleDownload{
          .done = std::move(done),
          .message = GObjectRef<SoupMessage>(message)});
}

void DevServerHelper::openPackagerConnection(
    PackagerConnection::Handlers handlers) {
  if (packagerConnection_) {
    return;
  }
  packagerConnection_ = std::make_unique<PackagerConnection>(
      session_, packagerConnectionUrl(), std::move(handlers));
}

void DevServerHelper::openInspectorConnection() {
  if (inspectorConnection_) {
    return;
  }
  inspectorConnection_ = std::make_unique<InspectorPackagerConnection>(
      inspectorUrl(),
      deviceName_,
      appName_,
      std::make_unique<InspectorPackagerConnectionDelegate>(session_));
  inspectorConnection_->connect();
}

void DevServerHelper::openDebugger() const {
  const std::string url = "http://" + server_.host + ":" +
      std::to_string(server_.port) + "/open-debugger?device=" + deviceId_;
  g_autoptr(SoupMessage) message = soup_message_new("POST", url.c_str());
  if (message == nullptr) {
    LOG(WARNING) << "Could not open the debugger: invalid URL " << url;
    return;
  }
  soup_session_send_and_read_async(
      session_,
      message,
      G_PRIORITY_DEFAULT,
      nullptr,
      [](GObject* session, GAsyncResult* result, gpointer /*data*/) {
        g_autoptr(GError) error = nullptr;
        g_autoptr(GBytes) body = soup_session_send_and_read_finish(
            SOUP_SESSION(session), result, &error);
        if (error != nullptr) {
          LOG(WARNING) << "Could not open the debugger: " << error->message;
        }
      },
      nullptr);
}

} // namespace rngtk
