#include "ToolbarViewComponentView.h"

#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/Slot.h>

#include <algorithm>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

AdwToolbarStyle toolbarStyle(AdwToolbarViewTopBarStyle style) {
  switch (style) {
    case AdwToolbarViewTopBarStyle::Raised:
      return ADW_TOOLBAR_RAISED;
    case AdwToolbarViewTopBarStyle::RaisedBorder:
      return ADW_TOOLBAR_RAISED_BORDER;
    default:
      return ADW_TOOLBAR_FLAT;
  }
}

AdwToolbarStyle toolbarStyle(AdwToolbarViewBottomBarStyle style) {
  switch (style) {
    case AdwToolbarViewBottomBarStyle::Raised:
      return ADW_TOOLBAR_RAISED;
    case AdwToolbarViewBottomBarStyle::RaisedBorder:
      return ADW_TOOLBAR_RAISED_BORDER;
    default:
      return ADW_TOOLBAR_FLAT;
  }
}

bool isContent(RngtkView* child) {
  return slotName(child) == "content";
}

// Those of `views` that `held` does not hold.
std::vector<RngtkView*> notHeldBy(
    std::vector<RngtkView*> views,
    const HeldViews& held) {
  std::erase_if(views, [&](RngtkView* view) {
    return std::ranges::find(held.get(), view) != held.get().end();
  });
  return views;
}

} // namespace

ToolbarViewComponentView::ToolbarViewComponentView(RngtkView* view)
    : ComponentView(view),
      toolbarView_(ADW_TOOLBAR_VIEW(adw_toolbar_view_new())),
      topBars_(
          HeldViews::Adds::Last,
          {},
          [this](GtkWidget* bar) {
            adw_toolbar_view_add_top_bar(toolbarView_, bar);
          },
          [this](GtkWidget* bar) {
            adw_toolbar_view_remove(toolbarView_, bar);
          }),
      bottomBars_(
          HeldViews::Adds::Last,
          {},
          [this](GtkWidget* bar) {
            adw_toolbar_view_add_bottom_bar(toolbarView_, bar);
          },
          [this](GtkWidget* bar) {
            adw_toolbar_view_remove(toolbarView_, bar);
          }),
      // GTK fills it between the bars.
      content_({}, [this](GtkWidget* content) {
        adw_toolbar_view_set_content(toolbarView_, content);
      }) {
  setViewNativeChild(view_, GTK_WIDGET(toolbarView_));
}

ToolbarViewComponentView::~ToolbarViewComponentView() {
  topBars_.set({});
  bottomBars_.set({});
  content_.set(nullptr);
  setViewNativeChild(view_, nullptr);
}

void ToolbarViewComponentView::mountChild(RngtkView* child, int index) {
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  placeChildren();
}

void ToolbarViewComponentView::unmountChild(RngtkView* child, int /*index*/) {
  std::erase(children_, child);
  placeChildren();
}

void ToolbarViewComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwToolbarViewProps&>(*props);
  adw_toolbar_view_set_top_bar_style(
      toolbarView_, toolbarStyle(newProps.topBarStyle));
  adw_toolbar_view_set_bottom_bar_style(
      toolbarView_, toolbarStyle(newProps.bottomBarStyle));
  adw_toolbar_view_set_extend_content_to_top_edge(
      toolbarView_, newProps.extendContentToTopEdge);
  adw_toolbar_view_set_extend_content_to_bottom_edge(
      toolbarView_, newProps.extendContentToBottomEdge);
  adw_toolbar_view_set_reveal_top_bars(toolbarView_, newProps.revealTopBars);
  adw_toolbar_view_set_reveal_bottom_bars(
      toolbarView_, newProps.revealBottomBars);
}

void ToolbarViewComponentView::placeChildren() {
  const auto content = std::ranges::find_if(children_, isContent);
  std::vector<RngtkView*> topBars(children_.begin(), content);
  std::vector<RngtkView*> bottomBars(
      content != children_.end() ? content + 1 : content, children_.end());
  // A bar that moves from the top to the bottom, or back, as the content
  // comes or goes, leaves the one before it joins the other.
  topBars_.set(notHeldBy(topBars, bottomBars_));
  bottomBars_.set(std::move(bottomBars));
  topBars_.set(std::move(topBars));
  content_.set(content != children_.end() ? *content : nullptr);
}

} // namespace rngtk::widgets
