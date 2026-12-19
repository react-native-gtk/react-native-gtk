#include <rngtk/TitleBar.h>

#include "app/AppWindow.h"

#include <adwaita.h>

namespace rngtk {

TitleBarRequest::TitleBarRequest(GtkWidget* widget, bool hidden)
    : widget_(widget), hidden_(hidden) {
  g_signal_connect(widget_, "map", G_CALLBACK(onMap), this);
  g_signal_connect(widget_, "unmap", G_CALLBACK(onUnmap), this);
  if (gtk_widget_get_mapped(widget_)) {
    onMap(widget_, this);
  }
}

TitleBarRequest::~TitleBarRequest() {
  g_signal_handlers_disconnect_by_data(widget_, this);
  if (window_ != nullptr) {
    window_->popTitleBar(this);
  }
}

void TitleBarRequest::setHidden(bool hidden) {
  if (hidden == hidden_) {
    return;
  }
  hidden_ = hidden;
  if (window_ != nullptr) {
    window_->titleBarChanged();
  }
}

// At once, in the transaction that mounts the widget's view, so the window's
// title bar and the app's own header bars change in the same frame.
void TitleBarRequest::onMap(GtkWidget* widget, gpointer self) {
  auto* request = static_cast<TitleBarRequest*>(self);
  if (gtk_widget_get_ancestor(widget, ADW_TYPE_DIALOG) != nullptr) {
    return;
  }
  request->window_ = AppWindow::of(widget);
  if (request->window_ != nullptr) {
    request->window_->pushTitleBar(request);
  }
}

void TitleBarRequest::onUnmap(GtkWidget* /*widget*/, gpointer self) {
  auto* request = static_cast<TitleBarRequest*>(self);
  if (request->window_ != nullptr) {
    request->window_->popTitleBar(request);
    request->window_ = nullptr;
  }
}

} // namespace rngtk
