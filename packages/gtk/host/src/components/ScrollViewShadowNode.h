#pragma once

#include "modules/I18nUtil.h"

#include <React/Graphics.h>
#include <React/RendererCore.h>
#include <React/View.h>
#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewProps.h>

namespace rngtk {

extern const char ScrollViewComponentName[];

// What a ScrollView's shadow node keeps, as React Native's ScrollViewState
// does, with the room its scrollbars take.
struct ScrollViewState {
  // Where it is scrolled to, which the component view keeps current.
  facebook::react::Point contentOffset;
  // What its content takes, from its children's frames, from inside its
  // border and its scrollbar's room, where the scrolled window shows it.
  facebook::react::Rect contentBoundingRect;
  // The room the desktop's scrollbars take beside the content, as
  // DesktopSettings has it, which the component view keeps it in step with.
  facebook::react::Size scrollbars;
  // How the app lays out: right to left, the scrollbar of a vertical one is on
  // the left.
  I18nUtil::Layout appLayout;
};

// Whether GTK shows the scrollbar of the way a ScrollView scrolls, when the
// content overflows: unless it can't scroll or hides its indicator.
bool showsScrollbar(const facebook::react::ScrollViewProps& props);

// React Native's ScrollViewShadowNode, with room for a scrollbar that shows
// beside the content, as one does with GNOME's Overlay Scrollbars off: the
// content is laid out at the width it leaves, not under it. The room goes
// between the border and the padding on the scrollbar's side, where CSS puts
// a scrollbar's gutter, and stays while the content fits, as CSS's
// `scrollbar-gutter: stable` keeps it. Android and iOS have no such
// scrollbars, so React Native's has no such room.
class ScrollViewShadowNode final
    : public facebook::react::ConcreteViewShadowNode<
          ScrollViewComponentName,
          facebook::react::ScrollViewProps,
          facebook::react::ScrollViewEventEmitter,
          ScrollViewState> {
 public:
  ScrollViewShadowNode(
      const facebook::react::ShadowNodeFragment& fragment,
      const facebook::react::ShadowNodeFamily::Shared& family,
      facebook::react::ShadowNodeTraits traits);
  ScrollViewShadowNode(
      const facebook::react::ShadowNode& sourceShadowNode,
      const facebook::react::ShadowNodeFragment& fragment);

  static ScrollViewState initialStateData(
      const facebook::react::Props::Shared& props,
      const facebook::react::ShadowNodeFamily::Shared& family,
      const facebook::react::ComponentDescriptor& componentDescriptor);

  void layout(facebook::react::LayoutContext layoutContext) override;
  facebook::react::Point getContentOriginOffset(
      bool includeTransform) const override;

 private:
  // Adds the scrollbar's room to the border the props give, on the side
  // GTK shows the scrollbar the ScrollView scrolls with, if it shows one.
  void reserveScrollbarRoom();
  void updateStateIfNeeded();
  // Right to left, Yoga puts the content at the right, where what overflows
  // has a negative position, which can't be scrolled to: from the left
  // instead, as React Native's does, and content that fits at the right, where
  // GTK shows it, inside the border.
  void updateScrollContentOffsetIfNeeded();
};

using ScrollViewComponentDescriptor =
    facebook::react::ConcreteComponentDescriptor<ScrollViewShadowNode>;

} // namespace rngtk
