#include "NavigationSplitViewComponentView.h"

#include "NavigationPageComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

NavigationPageComponentView* pageViewOf(RngtkView* view) {
  return dynamic_cast<NavigationPageComponentView*>(componentViewOf(view));
}

// Sets a property to a prop's value, or, for 0, as an unset prop is, to
// libadwaita's own.
void setDoubleProperty(GObject* object, const char* name, Float value) {
  if (value == 0) {
    GParamSpec* spec =
        g_object_class_find_property(G_OBJECT_GET_CLASS(object), name);
    g_object_set_property(object, name, g_param_spec_get_default_value(spec));
  } else {
    g_object_set(object, name, static_cast<double>(value), nullptr);
  }
}

} // namespace

NavigationSplitViewComponentView::NavigationSplitViewComponentView(
    RngtkView* view)
    : ComponentView(view),
      splitView_(ADW_NAVIGATION_SPLIT_VIEW(adw_navigation_split_view_new())) {
  g_signal_connect(
      splitView_,
      "notify::show-content",
      G_CALLBACK(onShowContentChanged),
      this);
  setViewNativeChild(view_, GTK_WIDGET(splitView_));
}

NavigationSplitViewComponentView::~NavigationSplitViewComponentView() {
  g_signal_handlers_disconnect_by_data(splitView_, this);
  // Destroys the split view, which removes its pages.
  setViewNativeChild(view_, nullptr);
  for (const auto& page : pages_) {
    adw_navigation_page_set_child(page.page.get(), nullptr);
  }
}

void NavigationSplitViewComponentView::mountChild(RngtkView* child, int index) {
  auto* pageView = pageViewOf(child);
  if (pageView == nullptr) {
    LOG(WARNING) << "A NavigationSplitView's children must be NavigationPages";
    return;
  }
  AdwNavigationPage* page = pageView->page();
  adw_navigation_page_set_child(page, GTK_WIDGET(child));
  pages_.insert(
      pages_.begin() + std::clamp(index, 0, static_cast<int>(pages_.size())),
      Page{
          .view = child,
          .page = GObjectRef<AdwNavigationPage>(
              ADW_NAVIGATION_PAGE(g_object_ref(page))),
      });
  updatePages();
}

void NavigationSplitViewComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  auto page = std::ranges::find(pages_, child, &Page::view);
  if (page == pages_.end()) {
    return;
  }
  // Held until its child is out of it.
  const auto removed = std::move(page->page);
  pages_.erase(page);
  updatePages();
  adw_navigation_page_set_child(removed.get(), nullptr);
}

void NavigationSplitViewComponentView::updatePages() {
  const auto pageAt = [this](size_t index) {
    return index < pages_.size() ? pages_[index].page.get() : nullptr;
  };
  if (pages_.size() > 2) {
    LOG(WARNING) << "A NavigationSplitView shows two NavigationPages only";
  }
  AdwNavigationPage* sidebar = pageAt(0);
  AdwNavigationPage* content = pageAt(1);
  changing_ = true;
  if (adw_navigation_split_view_get_sidebar(splitView_) != sidebar) {
    adw_navigation_split_view_set_sidebar(splitView_, sidebar);
  }
  if (adw_navigation_split_view_get_content(splitView_) != content) {
    adw_navigation_split_view_set_content(splitView_, content);
  }
  changing_ = false;
}

void NavigationSplitViewComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setShowContent") {
    setShowContent(args[0].asBool());
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void NavigationSplitViewComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps =
      static_cast<const AdwNavigationSplitViewProps&>(*props);
  changing_ = true;
  adw_navigation_split_view_set_collapsed(splitView_, newProps.collapsed);
  setDoubleProperty(
      G_OBJECT(splitView_), "min-sidebar-width", newProps.minSidebarWidth);
  setDoubleProperty(
      G_OBJECT(splitView_), "max-sidebar-width", newProps.maxSidebarWidth);
  setDoubleProperty(
      G_OBJECT(splitView_),
      "sidebar-width-fraction",
      newProps.sidebarWidthFraction);
  changing_ = false;
  setShowContent(newProps.showContent);
}

void NavigationSplitViewComponentView::setShowContent(bool showContent) {
  showContent_ = showContent;
  changing_ = true;
  adw_navigation_split_view_set_show_content(splitView_, showContent);
  changing_ = false;
}

void NavigationSplitViewComponentView::onShowContentChanged(
    GObject* /*splitView*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* splitView = static_cast<NavigationSplitViewComponentView*>(self);
  const bool showContent =
      adw_navigation_split_view_get_show_content(splitView->splitView_);
  if (splitView->changing_ || showContent == splitView->showContent_) {
    return;
  }
  if (const auto* emitter =
          splitView->eventEmitterAs<AdwNavigationSplitViewEventEmitter>()) {
    emitter->onShowContentChange({.showContent = showContent});
  }
}

} // namespace rngtk::adwaita
