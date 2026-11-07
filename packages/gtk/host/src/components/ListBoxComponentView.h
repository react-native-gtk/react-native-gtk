#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>
#include <vector>

namespace rngtk {

class ListBoxRowComponentView;

// `packages/gtk/list-box`'s list.
class ListBoxProps final : public facebook::react::ViewProps {
 public:
  ListBoxProps() = default;
  ListBoxProps(
      const facebook::react::PropsParserContext& context,
      const ListBoxProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  // A style class of the theme for lists, such as navigation-sidebar.
  std::string appearance;
  // none, single or browse, as GtkSelectionMode's.
  std::string selectionMode;
};

class ListBoxEventEmitter final : public facebook::react::ViewEventEmitter {
 public:
  using facebook::react::ViewEventEmitter::ViewEventEmitter;

  // A person left no row selected, as Ctrl and a click do to the selected
  // one.
  void onUnselect() const;
};

extern const char ListBoxComponentName[];

using ListBoxShadowNode = SizedByGtkShadowNode<
    ListBoxComponentName,
    ListBoxProps,
    ListBoxEventEmitter>;
using ListBoxComponentDescriptor =
    SizedByGtkComponentDescriptor<ListBoxShadowNode>;

// Shows a ListBox as a GtkListBox, which holds its children's rows (their
// containerChild): ListBoxRows, rows packages add, as libadwaita's, and
// spacers. GTK sizes it, as tall as its rows for the width it has. A person
// selects and activates rows as GTK has it, which it reports; the rows' props
// say which are selected, and applySelection applies them again, as a
// Switch's value applies, so a selection the app ignores does not stay. After
// each layout, it tells its rows their extents, which a FlatList lays its
// cells out at. In what scrolls it, the keys move a page of rows, as in a
// list a viewport holds. Main thread only.
class ListBoxComponentView : public ComponentView {
 public:
  explicit ListBoxComponentView(RngtkView* view);
  ~ListBoxComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  void updateLayoutMetrics(
      const facebook::react::LayoutMetrics& layoutMetrics,
      const facebook::react::LayoutMetrics& oldLayoutMetrics) override;

 private:
  struct Child {
    RngtkView* view;
    GtkWidget* row;
    // Null for a row a package adds.
    ListBoxRowComponentView* rowView;
  };

  static void onMap(GtkWidget* listBox, gpointer self);
  static void onUnmap(GtkWidget* listBox, gpointer self);
  static void onSurfaceLayout(
      GdkSurface* surface,
      int width,
      int height,
      gpointer self);
  static void
  onRowSelected(GtkListBox* listBox, GtkListBoxRow* row, gpointer self);
  static void
  onRowActivated(GtkListBox* listBox, GtkListBoxRow* row, gpointer self);

  static void onScrollAdjustmentChanged(GtkAdjustment* scroll, gpointer self);

  ListBoxRowComponentView* rowViewOf(GtkListBoxRow* row) const;
  void applySelection();
  void reportExtents();
  void disconnectSurface();
  void connectScrollAdjustment();
  void disconnectScrollAdjustment();
  void updateAdjustment();

  GtkListBox* const listBox_;
  std::vector<Child> children_;
  std::string appearance_;
  // Where the list is in what holds it, which extents are from.
  facebook::react::Point origin_;
  GdkSurface* surface_{nullptr};
  gulong layoutHandler_{0};
  // The vertical adjustment of what scrolls the list, while it is mapped in
  // one. A reference.
  GtkAdjustment* scrollAdjustment_{nullptr};
  // The list's own, with the page of what scrolls it. A reference.
  GtkAdjustment* const adjustment_;
  // While it applies the rows' props, or changes its rows.
  bool isApplyingSelection_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
