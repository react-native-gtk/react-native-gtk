#include "ToolbarViewComponentView.h"

#include "ToolbarViewContentComponentView.h"

#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <algorithm>

namespace rngtk {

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
  return dynamic_cast<ToolbarViewContentComponentView*>(
             componentViewOf(child)) != nullptr;
}

} // namespace

ToolbarViewComponentView::ToolbarViewComponentView(RngtkView* view)
    : ComponentView(view),
      toolbarView_(ADW_TOOLBAR_VIEW(adw_toolbar_view_new())) {
  setViewNativeChild(view_, GTK_WIDGET(toolbarView_));
}

ToolbarViewComponentView::~ToolbarViewComponentView() {
  for (const auto& [child, slot] : placement_) {
    remove(child, slot);
  }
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
}

void ToolbarViewComponentView::placeChildren() {
  const auto content = std::ranges::find_if(children_, isContent);
  Placement placement;
  for (auto child = children_.begin(); child != children_.end(); ++child) {
    placement.emplace_back(
        *child,
        child < content        ? Slot::TopBar
            : child == content ? Slot::Content
                               : Slot::BottomBar);
  }
  if (placement == placement_) {
    return;
  }
  for (const auto& [child, slot] : placement_) {
    remove(child, slot);
  }
  for (const auto& [child, slot] : placement) {
    place(child, slot);
  }
  placement_ = std::move(placement);
}

void ToolbarViewComponentView::place(RngtkView* child, Slot slot) {
  switch (slot) {
    case Slot::TopBar:
      // The toolbar view gives its bars its width, as their layout does.
      setViewWidthSizedByGtk(child, true);
      adw_toolbar_view_add_top_bar(toolbarView_, GTK_WIDGET(child));
      break;
    case Slot::Content:
      adw_toolbar_view_set_content(toolbarView_, GTK_WIDGET(child));
      break;
    case Slot::BottomBar:
      setViewWidthSizedByGtk(child, true);
      adw_toolbar_view_add_bottom_bar(toolbarView_, GTK_WIDGET(child));
      break;
  }
}

void ToolbarViewComponentView::remove(RngtkView* child, Slot slot) {
  if (slot == Slot::Content) {
    adw_toolbar_view_set_content(toolbarView_, nullptr);
  } else {
    setViewWidthSizedByGtk(child, false);
    adw_toolbar_view_remove(toolbarView_, GTK_WIDGET(child));
  }
}

} // namespace rngtk
