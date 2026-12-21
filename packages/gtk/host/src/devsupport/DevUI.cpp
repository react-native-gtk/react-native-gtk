#include "devsupport/DevUI.h"

#include "runtime/MainThread.h"

namespace rngtk {

namespace {

// Below a header bar, so that its title and the window's buttons stay
// visible.
constexpr int kTopMargin = 56;
constexpr int kSideMargin = 12;
constexpr int kSpacing = 6;

// A bar in GTK's on-screen display style, with `text`, inset from the bar's
// ends a little further than its buttons.
GtkWidget* osdBar(GtkWidget* text) {
  GtkWidget* bar = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, kSpacing);
  gtk_widget_add_css_class(bar, "osd");
  gtk_widget_add_css_class(bar, "toolbar");
  gtk_widget_set_halign(bar, GTK_ALIGN_CENTER);
  gtk_widget_set_visible(bar, FALSE);
  gtk_widget_set_margin_start(text, kSpacing);
  gtk_widget_set_margin_end(text, kSpacing);
  gtk_box_append(GTK_BOX(bar), text);
  return bar;
}

// Calls `method` on `devUI` when `button` is clicked, while it lasts. The
// window owns the button, and may outlast it: the signal keeps a weak
// reference, which it frees with itself.
void onClicked(
    GtkWidget* button,
    const std::shared_ptr<DevUI>& devUI,
    void (*method)(DevUI&)) {
  struct Target {
    std::weak_ptr<DevUI> devUI;
    void (*method)(DevUI&);
  };
  g_signal_connect_data(
      button,
      "clicked",
      G_CALLBACK(+[](GtkButton* /*button*/, gpointer data) {
        auto* target = static_cast<Target*>(data);
        if (auto devUI = target->devUI.lock()) {
          target->method(*devUI);
        }
      }),
      new Target{devUI, method},
      [](gpointer data, GClosure* /*closure*/) {
        delete static_cast<Target*>(data);
      },
      GConnectFlags{});
}

} // namespace

DevUI::DevUI(std::string devServer, const Widgets& widgets)
    : devServer_(std::move(devServer)),
      bars_(widgets.bars),
      messageBar_(widgets.messageBar),
      message_(widgets.message),
      messageActions_(widgets.messageActions),
      debuggerBar_(widgets.debuggerBar) {}

std::shared_ptr<DevUI> DevUI::create(std::string devServer) {
  Widgets widgets{};
  widgets.bars = gtk_box_new(GTK_ORIENTATION_VERTICAL, kSpacing);
  gtk_widget_set_halign(widgets.bars, GTK_ALIGN_CENTER);
  gtk_widget_set_valign(widgets.bars, GTK_ALIGN_START);
  gtk_widget_set_margin_top(widgets.bars, kTopMargin);
  gtk_widget_set_margin_start(widgets.bars, kSideMargin);
  gtk_widget_set_margin_end(widgets.bars, kSideMargin);
  gtk_widget_set_visible(widgets.bars, FALSE);

  widgets.message = gtk_label_new(nullptr);
  gtk_label_set_ellipsize(GTK_LABEL(widgets.message), PANGO_ELLIPSIZE_END);
  widgets.messageBar = osdBar(widgets.message);
  widgets.messageActions = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, kSpacing);
  GtkWidget* reload = gtk_button_new_with_label("Reload");
  gtk_box_append(GTK_BOX(widgets.messageActions), reload);
  GtkWidget* close = gtk_button_new_from_icon_name("window-close-symbolic");
  gtk_widget_add_css_class(close, "circular");
  gtk_widget_set_tooltip_text(close, "Close");
  gtk_accessible_update_property(
      GTK_ACCESSIBLE(close), GTK_ACCESSIBLE_PROPERTY_LABEL, "Close", -1);
  gtk_box_append(GTK_BOX(widgets.messageActions), close);
  gtk_box_append(GTK_BOX(widgets.messageBar), widgets.messageActions);
  gtk_box_append(GTK_BOX(widgets.bars), widgets.messageBar);

  widgets.debuggerBar = osdBar(gtk_label_new("Paused in debugger"));
  GtkWidget* resume = gtk_button_new_with_label("Resume");
  gtk_box_append(GTK_BOX(widgets.debuggerBar), resume);
  gtk_box_append(GTK_BOX(widgets.bars), widgets.debuggerBar);

  // The constructor is private, so make_shared cannot call it.
  auto devUI = std::shared_ptr<DevUI>(new DevUI(std::move(devServer), widgets));
  onClicked(reload, devUI, [](DevUI& devUI) {
    // Taken before hiding the message, which drops it.
    auto reload = std::move(devUI.reload_);
    devUI.hideMessage();
    if (reload) {
      reload();
    }
  });
  onClicked(close, devUI, [](DevUI& devUI) { devUI.hideMessage(); });
  onClicked(resume, devUI, [](DevUI& devUI) {
    if (devUI.resumeDebugger_) {
      devUI.resumeDebugger_();
    }
  });
  return devUI;
}

WeakWidget::Ref DevUI::widget() const {
  return bars_.get();
}

void DevUI::showDownloadBundleProgress() {
  runOnMain([](DevUI& devUI) {
    devUI.showMessage("Loading from " + devUI.devServer_ + "…", nullptr);
  });
}

void DevUI::hideDownloadBundleProgress() {
  runOnMain([](DevUI& devUI) { devUI.hideMessage(); });
}

void DevUI::showLoadingView(
    const std::string& message,
    std::function<void()> reload) {
  runOnMain([message, reload = std::move(reload)](DevUI& devUI) {
    devUI.showMessage(message, reload);
  });
}

void DevUI::hideLoadingView() {
  runOnMain([](DevUI& devUI) { devUI.hideMessage(); });
}

void DevUI::showDebuggerOverlay(std::function<void()> resumeDebugger) {
  runOnMain([resumeDebugger = std::move(resumeDebugger)](DevUI& devUI) {
    devUI.resumeDebugger_ = resumeDebugger;
    devUI.setBarVisible(devUI.debuggerBar_, true);
  });
}

void DevUI::hideDebuggerOverlay() {
  runOnMain([](DevUI& devUI) {
    devUI.resumeDebugger_ = nullptr;
    devUI.setBarVisible(devUI.debuggerBar_, false);
  });
}

void DevUI::runOnMain(std::function<void(DevUI&)> task) {
  runOnMainThread([weakThis = weak_from_this(), task = std::move(task)] {
    if (auto strongThis = weakThis.lock()) {
      task(*strongThis);
    }
  });
}

void DevUI::showMessage(
    const std::string& message,
    std::function<void()> reload) {
  auto label = message_.get();
  auto actions = messageActions_.get();
  if (!label || !actions) {
    return;
  }
  gtk_label_set_text(GTK_LABEL(label.get()), message.c_str());
  gtk_widget_set_visible(actions.get(), reload != nullptr);
  setBarVisible(messageBar_, true);
  reload_ = std::move(reload);
}

void DevUI::hideMessage() {
  reload_ = nullptr;
  setBarVisible(messageBar_, false);
}

void DevUI::setBarVisible(const WeakWidget& bar, bool visible) {
  auto bars = bars_.get();
  auto widget = bar.get();
  if (!bars || !widget) {
    return;
  }
  gtk_widget_set_visible(widget.get(), visible);
  bool anyVisible = false;
  for (GtkWidget* child = gtk_widget_get_first_child(bars.get());
       child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    anyVisible = anyVisible || gtk_widget_get_visible(child);
  }
  gtk_widget_set_visible(bars.get(), anyVisible);
}

} // namespace rngtk
