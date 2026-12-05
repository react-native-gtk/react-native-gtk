#include "modules/LinkingModule.h"

#include "app/AppWindow.h"
#include "runtime/MainThread.h"

#include <gtk/gtk.h>

namespace rngtk {

using namespace facebook::react;

namespace {

struct LaunchRequest {
  AsyncPromise<> promise;
  std::string url;
};

void onLaunched(GObject* launcher, GAsyncResult* result, gpointer data) {
  std::unique_ptr<LaunchRequest> request(static_cast<LaunchRequest*>(data));
  g_autoptr(GError) error = nullptr;
  if (gtk_uri_launcher_launch_finish(
          GTK_URI_LAUNCHER(launcher), result, &error)) {
    request->promise.resolve();
  } else {
    request->promise.reject(
        Error("Unable to open URL: " + request->url + ": " + error->message));
  }
}

} // namespace

AsyncPromise<std::optional<std::string>> LinkingModule::getInitialURL(
    facebook::jsi::Runtime& rt) {
  AsyncPromise<std::optional<std::string>> promise(rt, jsInvoker_);
  promise.resolve(openedUrls_->initialUrl());
  return promise;
}

AsyncPromise<bool> LinkingModule::canOpenURL(
    facebook::jsi::Runtime& rt,
    const std::string& url) {
  AsyncPromise<bool> promise(rt, jsInvoker_);
  runOnMainThread([promise, url]() mutable {
    g_autoptr(GtkUriLauncher) launcher = gtk_uri_launcher_new(url.c_str());
    promise.resolve(
        gtk_uri_launcher_can_launch(launcher, activeAppWindow()) != FALSE);
  });
  return promise;
}

AsyncPromise<> LinkingModule::openURL(
    facebook::jsi::Runtime& rt,
    const std::string& url) {
  AsyncPromise<> promise(rt, jsInvoker_);
  runOnMainThread([promise, url] {
    g_autoptr(GtkUriLauncher) launcher = gtk_uri_launcher_new(url.c_str());
    // The launch holds its own reference to the launcher.
    gtk_uri_launcher_launch(
        launcher,
        activeAppWindow(),
        nullptr,
        onLaunched,
        new LaunchRequest{.promise = promise, .url = url});
  });
  return promise;
}

AsyncPromise<> LinkingModule::openSettings(facebook::jsi::Runtime& rt) {
  AsyncPromise<> promise(rt, jsInvoker_);
  promise.reject(Error("Linking.openSettings is not supported on GTK"));
  return promise;
}

void LinkingModule::addListener(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& eventName) {
  if (eventName == "url" && !listening_) {
    listening_ = true;
    openedUrls_->setReceiver(weak_from_this());
  }
}

void LinkingModule::removeListeners(
    facebook::jsi::Runtime& /*rt*/,
    double /*count*/) {}

// Emitting only queues the events for JavaScript, in the order OpenedUrls
// keeps.
void LinkingModule::urlsOpened(std::vector<std::string> urls) {
  for (auto& url : urls) {
    emitDeviceEvent(
        "url",
        [url = std::move(url)](
            facebook::jsi::Runtime& rt,
            std::vector<facebook::jsi::Value>& args) {
          facebook::jsi::Object event(rt);
          event.setProperty(rt, "url", url);
          args.emplace_back(std::move(event));
        });
  }
}

} // namespace rngtk
