#pragma once

#include <rngtk/KeyboardFocusWatch.h>

#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>
#include <rngtk/SizedByGtk.h>

#include <memory>

namespace rngtk::widgets {

// GTK's list box row, and a spacer row: `src/ListBoxRowNativeComponent.ts`'s
// and `src/ListBoxSpacerNativeComponent.ts`'s specs.
inline constexpr char ListBoxRowComponentName[] = "GtkListBoxRow";
inline constexpr char ListBoxSpacerComponentName[] = "GtkListBoxSpacer";

using ListBoxRowShadowNode = SizedByGtkShadowNode<
    ListBoxRowComponentName,
    facebook::react::GtkListBoxRowProps,
    facebook::react::GtkListBoxRowEventEmitter>;
using ListBoxRowComponentDescriptor =
    SizedByGtkComponentDescriptor<ListBoxRowShadowNode>;

using ListBoxSpacerShadowNode = SizedByGtkShadowNode<
    ListBoxSpacerComponentName,
    facebook::react::GtkListBoxSpacerProps,
    facebook::react::GtkListBoxSpacerEventEmitter>;
using ListBoxSpacerComponentDescriptor =
    SizedByGtkComponentDescriptor<ListBoxSpacerShadowNode>;

// Shows a ListBoxRow as a GtkListBoxRow, which its ListBox holds in its view's
// place (SizedByGtk::setContainerChild), with its slot, "child", as wide as the
// row, and as tall as what it holds, centered in the row. A spacer
// (ListBoxSpacer) is a row the theme leaves alone, as its CSS name is its own,
// which no one can focus, select or activate, for what a FlatList shows between
// its items' rows. GTK places the row, and sizes it. Like libadwaita's
// rows, it sends onActivate as whatever list holds it activates it: a
// ListBox's, or that of a package's container, such as a preferences group's.
// Main thread only.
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

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  static void onParentChanged(GObject* row, GParamSpec* pspec, gpointer self);
  static void
  onRowActivated(GtkListBox* list, GtkListBoxRow* row, gpointer self);

  void disconnectList();

  // A reference.
  GtkListBoxRow* row_;
  const bool spacer_;
  // The list that holds it, while one does.
  GtkListBox* list_{nullptr};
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

} // namespace rngtk::widgets
