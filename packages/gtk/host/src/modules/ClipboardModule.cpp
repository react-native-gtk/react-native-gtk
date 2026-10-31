#include "modules/ClipboardModule.h"

#include "runtime/MainThread.h"

#include <gtk/gtk.h>

namespace rngtk {

using namespace facebook::react;

namespace {

GdkClipboard* displayClipboard() {
  return gdk_display_get_clipboard(gdk_display_get_default());
}

void onTextRead(GObject* clipboard, GAsyncResult* result, gpointer data) {
  auto* promise = static_cast<AsyncPromise<std::string>*>(data);
  GError* error = nullptr;
  gchar* text =
      gdk_clipboard_read_text_finish(GDK_CLIPBOARD(clipboard), result, &error);
  // No text on the clipboard is an error here, and an empty string to apps.
  g_clear_error(&error);
  promise->resolve(text != nullptr ? text : "");
  g_free(text);
  delete promise;
}

} // namespace

facebook::jsi::Object ClipboardModule::getConstants(
    facebook::jsi::Runtime& rt) {
  return facebook::jsi::Object(rt);
}

AsyncPromise<std::string> ClipboardModule::getString(
    facebook::jsi::Runtime& rt) {
  AsyncPromise<std::string> promise(rt, jsInvoker_);
  runOnMainThread([promise]() mutable {
    gdk_clipboard_read_text_async(
        displayClipboard(),
        nullptr,
        onTextRead,
        new AsyncPromise<std::string>(std::move(promise)));
  });
  return promise;
}

void ClipboardModule::setString(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& content) {
  runOnMainThread([content] {
    gdk_clipboard_set_text(displayClipboard(), content.c_str());
  });
}

} // namespace rngtk
