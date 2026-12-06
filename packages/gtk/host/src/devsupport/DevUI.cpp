#include "devsupport/DevUI.h"

#include <rngtk/WidgetStyle.h>
#include "mounting/ViewPropsConversions.h"
#include "runtime/MainThread.h"

namespace rngtk {

namespace {

constexpr int kDebuggerBarMargin = 12;
constexpr int kBannerPaddingX = 12;
constexpr int kBannerPaddingY = 6;

} // namespace

DevUI::DevUI(
    std::string devServer,
    GtkWidget* banner,
    GtkWidget* bannerLabel,
    GtkWidget* debuggerBar)
    : devServer_(std::move(devServer)),
      banner_(banner),
      bannerLabel_(bannerLabel),
      debuggerBar_(debuggerBar) {}

std::shared_ptr<DevUI> DevUI::create(std::string devServer) {
  // Across the top, as Android's and iOS's.
  GtkWidget* banner = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
  GtkWidget* bannerLabel = gtk_label_new(nullptr);
  gtk_widget_set_valign(banner, GTK_ALIGN_START);
  gtk_widget_set_hexpand(bannerLabel, TRUE);
  gtk_widget_set_margin_start(bannerLabel, kBannerPaddingX);
  gtk_widget_set_margin_end(bannerLabel, kBannerPaddingX);
  gtk_widget_set_margin_top(bannerLabel, kBannerPaddingY);
  gtk_widget_set_margin_bottom(bannerLabel, kBannerPaddingY);
  gtk_label_set_ellipsize(GTK_LABEL(bannerLabel), PANGO_ELLIPSIZE_END);
  gtk_box_append(GTK_BOX(banner), bannerLabel);
  gtk_widget_set_visible(banner, FALSE);
  // GTK's on-screen display style, centered at the top.
  GtkWidget* debuggerBar =
      gtk_box_new(GTK_ORIENTATION_HORIZONTAL, kDebuggerBarMargin);
  gtk_widget_add_css_class(debuggerBar, "osd");
  gtk_widget_add_css_class(debuggerBar, "toolbar");
  gtk_widget_set_halign(debuggerBar, GTK_ALIGN_CENTER);
  gtk_widget_set_valign(debuggerBar, GTK_ALIGN_START);
  gtk_widget_set_margin_top(debuggerBar, kDebuggerBarMargin);
  gtk_box_append(GTK_BOX(debuggerBar), gtk_label_new("Paused in debugger"));
  gtk_widget_set_visible(debuggerBar, FALSE);

  // The constructor is private, so make_shared cannot call it.
  auto devUI = std::shared_ptr<DevUI>(
      new DevUI(std::move(devServer), banner, bannerLabel, debuggerBar));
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
  gtk_box_append(GTK_BOX(debuggerBar), resume);
  return devUI;
}

std::vector<WeakWidget::Ref> DevUI::widgets() const {
  std::vector<WeakWidget::Ref> widgets;
  widgets.push_back(banner_.get());
  widgets.push_back(debuggerBar_.get());
  return widgets;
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

void DevUI::showDebuggerOverlay(std::function<void()> resumeDebugger) {
  runOnMain([resumeDebugger = std::move(resumeDebugger)](DevUI& devUI) {
    devUI.resumeDebugger_ = resumeDebugger;
    if (auto debuggerBar = devUI.debuggerBar_.get()) {
      gtk_widget_set_visible(debuggerBar.get(), TRUE);
    }
  });
}

void DevUI::hideDebuggerOverlay() {
  runOnMain([](DevUI& devUI) {
    devUI.resumeDebugger_ = nullptr;
    if (auto debuggerBar = devUI.debuggerBar_.get()) {
      gtk_widget_set_visible(debuggerBar.get(), FALSE);
    }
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
  auto banner = banner_.get();
  auto bannerLabel = bannerLabel_.get();
  if (!banner || !bannerLabel) {
    return;
  }
  gtk_label_set_text(GTK_LABEL(bannerLabel.get()), message.c_str());
  if (textColor && backgroundColor) {
    gtk_widget_remove_css_class(banner.get(), "osd");
    setWidgetStyle(
        banner.get(),
        std::string(kWidgetStyleSelector) + " { color: " +
            cssColor(toGdkRGBA(textColor, GdkRGBA{})) + "; background-color: " +
            cssColor(toGdkRGBA(backgroundColor, GdkRGBA{})) + "; }");
  } else {
    setWidgetStyle(banner.get(), "");
    gtk_widget_add_css_class(banner.get(), "osd");
  }
  gtk_widget_set_visible(banner.get(), TRUE);
}

void DevUI::hideBanner() {
  if (auto banner = banner_.get()) {
    gtk_widget_set_visible(banner.get(), FALSE);
  }
}

} // namespace rngtk
