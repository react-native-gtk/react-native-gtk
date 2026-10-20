#include "devsupport/DevUI.h"

#include "MainThread.h"
#include "mounting/ViewPropsConversions.h"
#include "mounting/WidgetStyle.h"

namespace rngtk {

namespace {

constexpr int kDebuggerBarMargin = 12;
constexpr int kBannerPaddingX = 12;
constexpr int kBannerPaddingY = 6;

} // namespace

DevUI::DevUI(std::string devServer)
    : devServer_(std::move(devServer)),
      banner_(gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0)),
      bannerLabel_(gtk_label_new(nullptr)),
      debuggerBar_(
          gtk_box_new(GTK_ORIENTATION_HORIZONTAL, kDebuggerBarMargin)) {
  // Across the top, as Android's and iOS's.
  gtk_widget_set_valign(banner_, GTK_ALIGN_START);
  gtk_widget_set_hexpand(bannerLabel_, TRUE);
  gtk_widget_set_margin_start(bannerLabel_, kBannerPaddingX);
  gtk_widget_set_margin_end(bannerLabel_, kBannerPaddingX);
  gtk_widget_set_margin_top(bannerLabel_, kBannerPaddingY);
  gtk_widget_set_margin_bottom(bannerLabel_, kBannerPaddingY);
  gtk_label_set_ellipsize(GTK_LABEL(bannerLabel_), PANGO_ELLIPSIZE_END);
  gtk_box_append(GTK_BOX(banner_), bannerLabel_);
  gtk_widget_set_visible(banner_, FALSE);

  // GTK's on-screen display style, centered at the top.
  gtk_widget_add_css_class(debuggerBar_, "osd");
  gtk_widget_add_css_class(debuggerBar_, "toolbar");
  gtk_widget_set_halign(debuggerBar_, GTK_ALIGN_CENTER);
  gtk_widget_set_valign(debuggerBar_, GTK_ALIGN_START);
  gtk_widget_set_margin_top(debuggerBar_, kDebuggerBarMargin);
  gtk_box_append(GTK_BOX(debuggerBar_), gtk_label_new("Paused in debugger"));
  gtk_widget_set_visible(debuggerBar_, FALSE);
}

std::shared_ptr<DevUI> DevUI::create(AppWindow& window, std::string devServer) {
  // The constructor is private, so make_shared cannot call it.
  auto devUI = std::shared_ptr<DevUI>(new DevUI(std::move(devServer)));
  GtkWidget* resume = gtk_button_new_with_label("Resume");
  // The window owns the button, and may outlast this: the signal keeps a
  // weak reference, which it frees with itself.
  using WeakDevUI = std::weak_ptr<DevUI>;
  g_signal_connect_data(
      resume,
      "clicked",
      G_CALLBACK(+[](GtkButton* /*button*/, gpointer data) {
        if (auto devUI = static_cast<WeakDevUI*>(data)->lock();
            devUI && devUI->resumeDebugger_) {
          devUI->resumeDebugger_();
        }
      }),
      new WeakDevUI(devUI),
      [](gpointer data, GClosure* /*closure*/) {
        delete static_cast<WeakDevUI*>(data);
      },
      GConnectFlags{});
  gtk_box_append(GTK_BOX(devUI->debuggerBar_), resume);
  window.addOverlay(devUI->banner_);
  window.addOverlay(devUI->debuggerBar_);
  return devUI;
}

void DevUI::showDownloadBundleProgress() {
  runOnMain([](DevUI& devUI) {
    devUI.showBanner("Loading from " + devUI.devServer_ + "…", {}, {});
  });
}

void DevUI::hideDownloadBundleProgress() {
  runOnMain([](DevUI& devUI) { devUI.hideBanner(); });
}

void DevUI::showLoadingView(
    const std::string& message,
    facebook::react::SharedColor textColor,
    facebook::react::SharedColor backgroundColor) {
  runOnMain([message, textColor, backgroundColor](DevUI& devUI) {
    devUI.showBanner(message, textColor, backgroundColor);
  });
}

void DevUI::hideLoadingView() {
  runOnMain([](DevUI& devUI) { devUI.hideBanner(); });
}

void DevUI::showDebuggerOverlay(std::function<void()>&& resumeDebugger) {
  runOnMain([resumeDebugger = std::move(resumeDebugger)](DevUI& devUI) {
    devUI.resumeDebugger_ = resumeDebugger;
    gtk_widget_set_visible(devUI.debuggerBar_, TRUE);
  });
}

void DevUI::hideDebuggerOverlay() {
  runOnMain([](DevUI& devUI) {
    devUI.resumeDebugger_ = nullptr;
    gtk_widget_set_visible(devUI.debuggerBar_, FALSE);
  });
}

void DevUI::runOnMain(std::function<void(DevUI&)> task) {
  runOnMainThread([weakThis = weak_from_this(), task = std::move(task)] {
    if (auto strongThis = weakThis.lock()) {
      task(*strongThis);
    }
  });
}

// In the colors DevLoadingView asks for, or GTK's on-screen display style.
void DevUI::showBanner(
    const std::string& message,
    facebook::react::SharedColor textColor,
    facebook::react::SharedColor backgroundColor) {
  gtk_label_set_text(GTK_LABEL(bannerLabel_), message.c_str());
  if (textColor && backgroundColor) {
    gtk_widget_remove_css_class(banner_, "osd");
    setWidgetStyle(
        banner_,
        std::string(kWidgetStyleSelector) + " { color: " +
            cssColor(toGdkRGBA(textColor, GdkRGBA{})) + "; background-color: " +
            cssColor(toGdkRGBA(backgroundColor, GdkRGBA{})) + "; }");
  } else {
    setWidgetStyle(banner_, "");
    gtk_widget_add_css_class(banner_, "osd");
  }
  gtk_widget_set_visible(banner_, TRUE);
}

void DevUI::hideBanner() {
  gtk_widget_set_visible(banner_, FALSE);
}

} // namespace rngtk
