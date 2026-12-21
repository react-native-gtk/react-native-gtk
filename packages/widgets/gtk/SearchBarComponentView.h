#pragma once

#include <adwaita.h>
#include <folly/dynamic.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk::widgets {

// GTK's search bar: `src/SearchBarNativeComponent.ts`'s spec, which React
// Native's specs have no counterpart for.
inline constexpr char SearchBarComponentName[] = "GtkSearchBar";

// Lays out a SearchBar at the size GTK gives its GtkSearchBar: where a
// toolbar view places it, or, in a view, as tall as GTK measures it, which
// changes as it slides in or out.
using SearchBarShadowNode = SizedByGtkShadowNode<
    SearchBarComponentName,
    facebook::react::GtkSearchBarProps,
    facebook::react::GtkSearchBarEventEmitter>;
using SearchBarComponentDescriptor =
    SizedByGtkComponentDescriptor<SearchBarShadowNode>;

// Drives a GtkSearchBar: it holds its child's entry, a GtkSearchEntry its
// container holds in the view's place (containerChildOf), clamped as wide as
// libadwaita clamps content, and connects it, so GTK opens the bar as a
// person types in its window, while the bar is mapped and typeToSearch says
// so, and closes it on Escape in the entry, clearing it. As Switch's value,
// searchMode applies when it changes, a person's changes are reported with
// onSearchModeChange, and setSearchMode runs. As the bar closes with the
// keyboard focus in it, the focus goes back to where it was as it opened.
// Main thread only.
class SearchBarComponentView : public ComponentView {
 public:
  explicit SearchBarComponentView(RngtkView* view);
  ~SearchBarComponentView() override;

  // The bar, which describes its search role.
  GtkAccessible* accessibilityElement() const override {
    return GTK_ACCESSIBLE(bar_);
  }

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;
  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  static void
  onSearchModeChanged(GObject* bar, GParamSpec* pspec, gpointer self);
  static void onInputIntercepted(GtkEditable* entry, gpointer self);
  static void onMapped(GtkWidget* bar, gpointer self);
  static void onUnmapped(GtkWidget* bar, gpointer self);

  // Without reporting it.
  void setSearchMode(bool searchMode);
  void setEntry(GtkWidget* entry);
  // Has the bar capture the keys typed in its window while it is mapped and
  // typeToSearch says so.
  void updateKeyCapture();
  // Keeps the window's focus widget, as the bar opens.
  void rememberFocus();
  // Gives the focus back to what rememberFocus kept, if the bar, which
  // closed, had it.
  void restoreFocus();

  GtkSearchBar* bar_;
  // The bar holds it.
  AdwClamp* clamp_;
  // The entry the clamp holds, which its view's component owns.
  GtkWidget* entry_{nullptr};
  RngtkView* entryView_{nullptr};
  // A reference to the window's focus widget as the bar opened.
  GtkWidget* previousFocus_{nullptr};
  bool typeToSearch_{true};
  bool settingSearchMode_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
