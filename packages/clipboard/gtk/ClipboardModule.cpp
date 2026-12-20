#include "ClipboardModule.h"

#include <rngtk/MainThread.h>

#include <gtk/gtk.h>

#include <utility>

namespace rngtk::clipboard {

using namespace facebook;
using namespace facebook::react;

namespace {

// The default display's clipboard, the one GTK's widgets copy to and paste
// from, which the display owns.
GdkClipboard* displayClipboard() {
  return gdk_display_get_clipboard(gdk_display_get_default());
}

// Whether the clipboard offers text in a format GTK converts to a string.
bool hasText(GdkClipboard* clipboard) {
  return gdk_content_formats_contain_gtype(
      gdk_clipboard_get_formats(clipboard), G_TYPE_STRING);
}

// The clipboard's changes, which go to the current React instance's module
// once its JavaScript listens. The handler lives as long as the app, as the
// display's clipboard does, and a replaced instance's listener expires.
// Main thread only.
struct Changes {
  gulong handler = 0;
  std::weak_ptr<ChangeListener> listener;
};

Changes& changes() {
  static Changes changes;
  return changes;
}

void onChanged(GdkClipboard* clipboard, gpointer /*data*/) {
  if (auto listener = changes().listener.lock()) {
    (*listener)(hasText(clipboard));
  }
}

void onRead(GObject* source, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AsyncPromise<std::optional<std::string>>> promise(
      static_cast<AsyncPromise<std::optional<std::string>>*>(data));
  g_autoptr(GError) error = nullptr;
  g_autofree char* text =
      gdk_clipboard_read_text_finish(GDK_CLIPBOARD(source), result, &error);
  if (text != nullptr) {
    promise->resolve(std::string(text));
  } else {
    promise->reject(Error(error->message));
  }
}

} // namespace

ClipboardModule::ClipboardModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeClipboardCxxSpec(std::move(jsInvoker)) {
  // Changes come on the main thread, and go on to the JavaScript thread,
  // where the module emits them if it still lives: the instance's JavaScript
  // thread runs nothing once the instance is gone.
  listener_ = std::make_shared<ChangeListener>();
  *listener_ = [this,
                invoker = jsInvoker_,
                alive =
                    std::weak_ptr<ChangeListener>(listener_)](bool hasString) {
    invoker->invokeAsync([this, alive, hasString] {
      if (alive.lock() != nullptr) {
        emitOnChange(ClipboardChange{.hasString = hasString});
      }
    });
  };
}

void ClipboardModule::setString(jsi::Runtime& /*rt*/, const std::string& text) {
  runOnMainThread(
      [text] { gdk_clipboard_set_text(displayClipboard(), text.c_str()); });
}

AsyncPromise<std::optional<std::string>> ClipboardModule::getString(
    jsi::Runtime& rt) {
  AsyncPromise<std::optional<std::string>> promise(rt, jsInvoker_);
  runOnMainThread([promise] {
    GdkClipboard* clipboard = displayClipboard();
    // Without text, there's nothing to read, which GTK would report as an
    // error.
    if (!hasText(clipboard)) {
      AsyncPromise<std::optional<std::string>>(promise).resolve(std::nullopt);
      return;
    }
    gdk_clipboard_read_text_async(
        clipboard,
        nullptr,
        onRead,
        new AsyncPromise<std::optional<std::string>>(promise));
  });
  return promise;
}

AsyncPromise<bool> ClipboardModule::hasString(jsi::Runtime& rt) {
  AsyncPromise<bool> promise(rt, jsInvoker_);
  runOnMainThread([promise] {
    AsyncPromise<bool>(promise).resolve(hasText(displayClipboard()));
  });
  return promise;
}

void ClipboardModule::startListening(jsi::Runtime& /*rt*/) {
  runOnMainThread([listener = std::weak_ptr<ChangeListener>(listener_)] {
    Changes& current = changes();
    if (current.handler == 0) {
      current.handler = g_signal_connect(
          displayClipboard(), "changed", G_CALLBACK(onChanged), nullptr);
    }
    current.listener = listener;
  });
}

} // namespace rngtk::clipboard
