#include "HeaderBarComponentView.h"

#include "HeaderBarSideComponentView.h"

#include <adwaita.h>

#include <algorithm>

namespace rngtk {

HeaderBarComponentView::HeaderBarComponentView(RngtkView* view)
    : ComponentView(view), headerBar_(adw_header_bar_new()) {
  setViewNativeChild(view_, headerBar_);
  g_signal_connect(
      gtk_settings_get_default(),
      "notify::gtk-xft-dpi",
      G_CALLBACK(onTextScaleChanged),
      this);
}

HeaderBarComponentView::~HeaderBarComponentView() {
  g_signal_handlers_disconnect_by_data(gtk_settings_get_default(), this);
  for (RngtkView* child : children_) {
    unpack(child);
  }
  setViewNativeChild(view_, nullptr);
}

void HeaderBarComponentView::mountChild(RngtkView* child, int /*index*/) {
  auto* side =
      dynamic_cast<HeaderBarSideComponentView*>(componentViewOf(child));
  if (side == nullptr) {
    return;
  }
  // GTK would stretch it to the header bar's height, past its frame.
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_CENTER);
  if (side->packType() == GTK_PACK_START) {
    adw_header_bar_pack_start(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  } else {
    adw_header_bar_pack_end(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  }
  side->setOnResize([this] { updateHeight(); });
  children_.push_back(child);
  updateHeight();
}

void HeaderBarComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (std::ranges::find(children_, child) == children_.end()) {
    return;
  }
  std::erase(children_, child);
  unpack(child);
  updateHeight();
}

void HeaderBarComponentView::unpack(RngtkView* child) {
  if (auto* side =
          dynamic_cast<HeaderBarSideComponentView*>(componentViewOf(child))) {
    side->setOnResize(nullptr);
  }
  adw_header_bar_remove(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_FILL);
}

void HeaderBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwHeaderBarProps&>(*props);
  auto* headerBar = ADW_HEADER_BAR(headerBar_);
  if (newProps.title.empty() && newProps.subtitle.empty()) {
    // The window's title.
    adw_header_bar_set_title_widget(headerBar, nullptr);
    windowTitle_ = nullptr;
  } else {
    if (windowTitle_ == nullptr) {
      windowTitle_ = adw_window_title_new("", "");
      adw_header_bar_set_title_widget(headerBar, windowTitle_);
    }
    adw_window_title_set_title(
        ADW_WINDOW_TITLE(windowTitle_), newProps.title.c_str());
    adw_window_title_set_subtitle(
        ADW_WINDOW_TITLE(windowTitle_), newProps.subtitle.c_str());
  }
  adw_header_bar_set_show_start_title_buttons(
      headerBar, newProps.showStartTitleButtons);
  adw_header_bar_set_show_end_title_buttons(
      headerBar, newProps.showEndTitleButtons);
  updateHeight();
}

void HeaderBarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ =
      std::static_pointer_cast<const HeaderBarShadowNode::ConcreteState>(state);
  updateHeight();
}

void HeaderBarComponentView::updateHeight() {
  int height = 0;
  gtk_widget_measure(
      headerBar_,
      GTK_ORIENTATION_VERTICAL,
      -1,
      nullptr,
      &height,
      nullptr,
      nullptr);
  if (state_ && state_->getData().height != static_cast<Float>(height)) {
    state_->updateState(HeaderBarState{static_cast<Float>(height)});
  }
}

void HeaderBarComponentView::onTextScaleChanged(
    GObject* /*settings*/,
    GParamSpec* /*property*/,
    gpointer self) {
  static_cast<HeaderBarComponentView*>(self)->updateHeight();
}

} // namespace rngtk
