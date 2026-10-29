#include "ViewStackComponentView.h"

#include "ViewStackPageComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <algorithm>
#include <unordered_map>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

ViewStackPageComponentView* pageViewOf(RngtkView* view) {
  return dynamic_cast<ViewStackPageComponentView*>(componentViewOf(view));
}

// The view stacks that have a nativeID, by it. Main thread only.
std::unordered_multimap<std::string, AdwViewStack*>& viewStacks() {
  static std::unordered_multimap<std::string, AdwViewStack*> stacks;
  return stacks;
}

void unregister(const std::string& nativeId, AdwViewStack* stack) {
  auto [begin, end] = viewStacks().equal_range(nativeId);
  for (auto it = begin; it != end; ++it) {
    if (it->second == stack) {
      viewStacks().erase(it);
      return;
    }
  }
}

} // namespace

ViewStackComponentView::ViewStackComponentView(RngtkView* view)
    : ComponentView(view), stack_(ADW_VIEW_STACK(adw_view_stack_new())) {
  g_signal_connect(
      stack_,
      "notify::visible-child-name",
      G_CALLBACK(onVisibleChildChanged),
      this);
  setViewNativeChild(view_, GTK_WIDGET(stack_));
}

ViewStackComponentView::~ViewStackComponentView() {
  unregister(nativeId_, stack_);
  g_signal_handlers_disconnect_by_data(stack_, this);
  for (RngtkView* page : pages_) {
    remove(page);
  }
  setViewNativeChild(view_, nullptr);
}

AdwViewStack* ViewStackComponentView::find(
    const std::string& nativeId,
    GtkWidget* widget) {
  GtkRoot* root = gtk_widget_get_root(widget);
  if (nativeId.empty() || root == nullptr) {
    return nullptr;
  }
  auto [begin, end] = viewStacks().equal_range(nativeId);
  for (auto it = begin; it != end; ++it) {
    if (gtk_widget_get_root(GTK_WIDGET(it->second)) == root) {
      return it->second;
    }
  }
  return nullptr;
}

void ViewStackComponentView::mountChild(RngtkView* child, int index) {
  if (pageViewOf(child) == nullptr) {
    LOG(WARNING) << "A ViewStack's children must be ViewStackPages";
    return;
  }
  const auto position =
      pages_.begin() + std::clamp(index, 0, static_cast<int>(pages_.size()));
  // A view stack adds pages at the end: those after it are added again.
  const std::vector<RngtkView*> after(position, pages_.end());
  changing_ = true;
  for (RngtkView* page : after) {
    remove(page);
  }
  pages_.insert(position, child);
  add(child);
  for (RngtkView* page : after) {
    add(page);
  }
  showVisiblePage();
  changing_ = false;
}

void ViewStackComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (std::ranges::find(pages_, child) == pages_.end()) {
    return;
  }
  std::erase(pages_, child);
  changing_ = true;
  remove(child);
  showVisiblePage();
  changing_ = false;
}

void ViewStackComponentView::add(RngtkView* page) {
  pageViewOf(page)->setPage(adw_view_stack_add(stack_, GTK_WIDGET(page)));
}

void ViewStackComponentView::remove(RngtkView* page) {
  pageViewOf(page)->setPage(nullptr);
  adw_view_stack_remove(stack_, GTK_WIDGET(page));
}

void ViewStackComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setVisiblePage") {
    visiblePage_ = args[0].asString();
    changing_ = true;
    showVisiblePage();
    changing_ = false;
  } else {
    LOG(WARNING) << "Unsupported ViewStack command " << commandName;
  }
}

void ViewStackComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwViewStackProps&>(*props);
  if (newProps.nativeId != nativeId_) {
    unregister(nativeId_, stack_);
    nativeId_ = newProps.nativeId;
    if (!nativeId_.empty()) {
      viewStacks().emplace(nativeId_, stack_);
    }
  }
  visiblePage_ = newProps.visiblePage;
  changing_ = true;
  showVisiblePage();
  changing_ = false;
}

void ViewStackComponentView::showVisiblePage() {
  if (!visiblePage_.empty() &&
      adw_view_stack_get_child_by_name(stack_, visiblePage_.c_str()) !=
          nullptr) {
    adw_view_stack_set_visible_child_name(stack_, visiblePage_.c_str());
  }
}

void ViewStackComponentView::onVisibleChildChanged(
    GObject* /*stack*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* viewStack = static_cast<ViewStackComponentView*>(self);
  const char* name = adw_view_stack_get_visible_child_name(viewStack->stack_);
  if (viewStack->changing_ || name == nullptr ||
      name == viewStack->visiblePage_) {
    return;
  }
  if (const auto* emitter =
          viewStack->eventEmitterAs<AdwViewStackEventEmitter>()) {
    emitter->onVisiblePageChange({.name = name});
  }
}

} // namespace rngtk::adwaita
