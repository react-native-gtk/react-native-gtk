#pragma once

#include "input/KeyboardFocus.h"

#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>
#include <rngtk/SizedByGtk.h>

#include <memory>

namespace rngtk {

// `packages/gtk/list-box`'s row.
class ListBoxRowProps final : public facebook::react::ViewProps {
 public:
  ListBoxRowProps() = default;
  ListBoxRowProps(
      const facebook::react::PropsParserContext& context,
      const ListBoxRowProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  bool selected{false};
  bool selectable{true};
  bool activatable{true};
};

class ListBoxRowEventEmitter final : public facebook::react::ViewEventEmitter {
 public:
  using facebook::react::ViewEventEmitter::ViewEventEmitter;

  // A person selected the row.
  void onSelect() const;
  // A person activated the row: a click, or Enter while it has the focus.
  void onActivate() const;
  // Where the row is in what holds its list, from the top of its border box
  // to the top of the next child's, or to the end of the list: the space the
  // list gives it, the theme's margins between rows included.
  void onExtentChange(float offset, float length) const;
  // The keyboard focus went into the row.
  void onFocusEnter() const;
};

extern const char ListBoxRowComponentName[];
extern const char ListBoxSpacerComponentName[];

using ListBoxRowShadowNode = SizedByGtkShadowNode<
    ListBoxRowComponentName,
    ListBoxRowProps,
    ListBoxRowEventEmitter>;
using ListBoxRowComponentDescriptor =
    SizedByGtkComponentDescriptor<ListBoxRowShadowNode>;

using ListBoxSpacerShadowNode = SizedByGtkShadowNode<
    ListBoxSpacerComponentName,
    facebook::react::ViewProps,
    facebook::react::ViewEventEmitter>;
using ListBoxSpacerComponentDescriptor =
    SizedByGtkComponentDescriptor<ListBoxSpacerShadowNode>;

// Shows a ListBoxRow as a GtkListBoxRow, which its ListBox holds in its view's
// place (SizedByGtk::setContainerChild), with its slot, "child", as wide as the
// row, and as tall as what it holds, centered in the row. A spacer
// (ListBoxSpacer) is a row the theme leaves alone, as its CSS name is its own,
// which no one can focus, select or activate, for what a FlatList shows between
// its items' rows. GTK places the row, and sizes it. Main thread only.
class ListBoxRowComponentView : public ComponentView {
 public:
  ListBoxRowComponentView(RngtkView* view, bool spacer);
  ~ListBoxRowComponentView() override;

  // The row, which describes its role and state, and its name from what it
  // holds.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(row_);
  }

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

  // Selects the row in its list, or not, as its props say.
  void applySelected();
  // Whether its props say it is selected.
  bool isSelectedByProps() const {
    return selectedByProps_;
  }
  void reportExtent(float offset, float length);
  void selected();
  void activated();

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  // A reference.
  GtkListBoxRow* const row_;
  const bool spacer_;
  // Sends focusEnter as the focus enters the row, for a row that is not a
  // spacer.
  std::unique_ptr<KeyboardFocusWatch> focusWatch_;
  HeldView child_;
  bool selectedByProps_{false};
  // What it reported last.
  float offset_{-1};
  float length_{-1};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
