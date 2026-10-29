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
  GError* error = nullptr;
  if (gtk_uri_launcher_launch_finish(
          GTK_URI_LAUNCHER(launcher), result, &error)) {
    request->promise.resolve();
  } else {
    request->promise.reject(
        Error("Unable to open URL: " + request->url + ": " + error->message));
    g_error_free(error);
  }
}

} // namespace

AsyncPromise<std::optional<std::string>> LinkingModule::getInitialURL(
    facebook::jsi::Runtime& rt) {
  AsyncPromise<std::optional<std::string>> promise(rt, jsInvoker_);
  promise.resolve(std::nullopt);
  return promise;
}

AsyncPromise<bool> LinkingModule::canOpenURL(
    facebook::jsi::Runtime& rt,
    const std::string& url) {
  AsyncPromise<bool> promise(rt, jsInvoker_);
  runOnMainThread([promise, url]() mutable {
    GtkUriLauncher* launcher = gtk_uri_launcher_new(url.c_str());
    promise.resolve(
        gtk_uri_launcher_can_launch(launcher, activeAppWindow()) != FALSE);
    g_object_unref(launcher);
  });
  return promise;
}

AsyncPromise<> LinkingModule::openURL(
    facebook::jsi::Runtime& rt,
    const std::string& url) {
  AsyncPromise<> promise(rt, jsInvoker_);
  runOnMainThread([promise, url] {
    GtkUriLauncher* launcher = gtk_uri_launcher_new(url.c_str());
    // The launch holds its own reference to the launcher.
    gtk_uri_launcher_launch(
        launcher,
        activeAppWindow(),
        nullptr,
        onLaunched,
        new LaunchRequest{.promise = promise, .url = url});
    g_object_unref(launcher);
  });
  return promise;
}

AsyncPromise<> LinkingModule::openSettings(facebook::jsi::Runtime& rt) {
  AsyncPromise<> promise(rt, jsInvoker_);
  promise.reject(Error("Linking.openSettings is not supported on GTK"));
  return promise;
}

// The host sends no url events yet.
void LinkingModule::addListener(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& /*eventName*/) {}

void LinkingModule::removeListeners(
    facebook::jsi::Runtime& /*rt*/,
    double /*count*/) {}

} // namespace rngtk
