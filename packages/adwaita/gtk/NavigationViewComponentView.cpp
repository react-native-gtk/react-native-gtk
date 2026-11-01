#include "NavigationViewComponentView.h"

#include "NavigationPageComponentView.h"

#include <glog/logging.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

std::vector<AdwNavigationPage*> navigationStack(
    AdwNavigationView* navigationView) {
  GListModel* model = adw_navigation_view_get_navigation_stack(navigationView);
  std::vector<AdwNavigationPage*> stack;
  const guint length = g_list_model_get_n_items(model);
  for (guint i = 0; i < length; ++i) {
    auto* page = ADW_NAVIGATION_PAGE(g_list_model_get_item(model, i));
    stack.push_back(page);
    // The navigation view holds it.
    g_object_unref(page);
  }
  g_object_unref(model);
  return stack;
}

bool contains(
    const std::vector<AdwNavigationPage*>& stack,
    AdwNavigationPage* page) {
  return std::ranges::find(stack, page) != stack.end();
}

} // namespace

NavigationViewComponentView::NavigationViewComponentView(RngtkView* view)
    : ComponentView(view),
      navigationView_(ADW_NAVIGATION_VIEW(adw_navigation_view_new())) {
  g_signal_connect(navigationView_, "popped", G_CALLBACK(onPopped), this);
  setViewNativeChild(view_, GTK_WIDGET(navigationView_));
}

NavigationViewComponentView::~NavigationViewComponentView() {
  g_signal_handlers_disconnect_by_data(navigationView_, this);
  // Destroys the navigation view, which removes its pages.
  setViewNativeChild(view_, nullptr);
  for (const auto& page : pages_) {
    if (adw_navigation_page_get_child(page.page) == GTK_WIDGET(page.view)) {
      adw_navigation_page_set_child(page.page, nullptr);
    }
    g_object_unref(page.page);
  }
  for (auto* page : unmountedPages_) {
    g_object_unref(page);
  }
}

void NavigationViewComponentView::mountChild(RngtkView* child, int index) {
  auto* pageView =
      dynamic_cast<NavigationPageComponentView*>(componentViewOf(child));
  if (pageView == nullptr) {
    LOG(WARNING) << "A NavigationView's children must be NavigationPages";
    return;
  }
  AdwNavigationPage* page = pageView->page();
  adw_navigation_page_set_child(page, GTK_WIDGET(child));
  pages_.insert(
      pages_.begin() + std::clamp(index, 0, static_cast<int>(pages_.size())),
      Page{
          .view = child,
          .page = ADW_NAVIGATION_PAGE(g_object_ref(page)),
      });
}

void NavigationViewComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  auto page = std::ranges::find(pages_, child, &Page::view);
  if (page == pages_.end()) {
    return;
  }
  // Unless it shows a picture of them instead.
  if (adw_navigation_page_get_child(page->page) == GTK_WIDGET(child)) {
    adw_navigation_page_set_child(page->page, nullptr);
  }
  unmountedPages_.push_back(page->page);
  pages_.erase(page);
}

void NavigationViewComponentView::mountingTransactionWillMount(
    const MountingTransaction& transaction) {
  // The pages the transaction deletes that show, and so may slide out.
  for (const auto& mutation : transaction.getMutations()) {
    if (mutation.type != ShadowViewMutation::Delete) {
      continue;
    }
    auto page = std::ranges::find_if(pages_, [&](const Page& page) {
      return viewTag(page.view) == mutation.oldChildShadowView.tag;
    });
    if (page != pages_.end() && gtk_widget_get_mapped(GTK_WIDGET(page->page))) {
      freeze(*page);
    }
  }
}

void NavigationViewComponentView::mountingTransactionDidMount(
    const MountingTransaction& /*transaction*/) {
  updateStack();
  for (auto* page : unmountedPages_) {
    g_object_unref(page);
  }
  unmountedPages_.clear();
}

void NavigationViewComponentView::updateStack() {
  std::vector<AdwNavigationPage*> stack;
  for (const auto& page : pages_) {
    if (!page.popped) {
      stack.push_back(page.page);
    }
  }
  const auto current = navigationStack(navigationView_);
  if (stack == current) {
    return;
  }
  AdwNavigationPage* visible = current.empty() ? nullptr : current.back();
  AdwNavigationPage* top = stack.empty() ? nullptr : stack.back();
  updatingStack_ = true;
  if (visible != nullptr && top != nullptr && top != visible &&
      contains(current, top) && !contains(stack, visible)) {
    // Back to a page in the stack, from one that leaves it: a pop, from the
    // visible page, to the stack with it on top.
    auto withVisible = stack;
    withVisible.push_back(visible);
    replaceStack(std::move(withVisible));
    adw_navigation_view_pop_to_page(navigationView_, top);
  } else if (
      visible != nullptr && top != nullptr && !contains(current, top) &&
      stack.size() >= 2 && stack[stack.size() - 2] == visible) {
    // A new page on the visible one: a push, onto the stack below it.
    replaceStack({stack.begin(), stack.end() - 1});
    adw_navigation_view_push(navigationView_, top);
  } else {
    replaceStack(std::move(stack));
  }
  updatingStack_ = false;
}

void NavigationViewComponentView::replaceStack(
    std::vector<AdwNavigationPage*> stack) {
  if (stack == navigationStack(navigationView_)) {
    return;
  }
  adw_navigation_view_replace(
      navigationView_, stack.data(), static_cast<int>(stack.size()));
}

void NavigationViewComponentView::freeze(const Page& page) {
  GtkWidget* view = GTK_WIDGET(page.view);
  GdkPaintable* paintable = gtk_widget_paintable_new(view);
  GdkPaintable* image = gdk_paintable_get_current_image(paintable);
  g_object_unref(paintable);
  GtkWidget* picture = gtk_picture_new_for_paintable(image);
  g_object_unref(image);
  gtk_picture_set_content_fit(GTK_PICTURE(picture), GTK_CONTENT_FIT_FILL);
  gtk_picture_set_can_shrink(GTK_PICTURE(picture), TRUE);
  GtkRoot* root = gtk_widget_get_root(view);
  GtkWidget* focus = root != nullptr ? gtk_root_get_focus(root) : nullptr;
  const bool hadFocus = focus != nullptr &&
      (focus == view || gtk_widget_is_ancestor(focus, view));
  adw_navigation_page_set_child(page.page, picture);
  // It shows nothing to assistive technologies. Once mapped, in the page that
  // shows, as GTK shows each widget it maps.
  gtk_accessible_update_state(
      GTK_ACCESSIBLE(picture), GTK_ACCESSIBLE_STATE_HIDDEN, TRUE, -1);
  if (hadFocus) {
    // So the navigation view gives the page it shows next the focus that
    // page had, as it does when the page it leaves has it.
    gtk_widget_set_focusable(picture, TRUE);
    gtk_widget_grab_focus(picture);
  }
}

void NavigationViewComponentView::onPopped(
    AdwNavigationView* /*navigationView*/,
    AdwNavigationPage* poppedPage,
    gpointer self) {
  auto* navigationView = static_cast<NavigationViewComponentView*>(self);
  if (navigationView->updatingStack_) {
    return;
  }
  auto page =
      std::ranges::find(navigationView->pages_, poppedPage, &Page::page);
  if (page == navigationView->pages_.end()) {
    return;
  }
  page->popped = true;
  if (auto* pageView = dynamic_cast<NavigationPageComponentView*>(
          componentViewOf(page->view))) {
    pageView->sendPopped();
  }
}

} // namespace rngtk::adwaita
