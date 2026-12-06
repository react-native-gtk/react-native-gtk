#pragma once

// Describes views to assistive technologies, such as screen readers, through
// GTK's accessibility API, as Android's ReactAccessibilityDelegate and iOS's
// component views describe theirs to their platforms'.

#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <rngtk/View.h>

#include <functional>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace rngtk {

// The type of widget a view of `type` takes, from its props as it is created,
// as GTK presents a widget's value only for some types: a plain view with one
// of the roles GTK gives ranges, such as a slider, and a value with a minimum,
// a maximum and a current value, gets one that implements GtkAccessibleRange,
// as GTK expects of those roles. A view given them later keeps its type, and
// presents only the value's text.
GType accessibleViewType(GType type, const facebook::react::ViewProps& props);

// The accessibility of a surface's views: their roles, names, descriptions,
// states, values and actions, from React Native's accessibility props. An
// accessible view without a label takes its content's, as iOS's does: the
// labels and text of the views in it. A live region announces its content
// when it changes, as on Android. Main thread only.
class ViewAccessibility {
 public:
  // Runs an action in a view's accessibilityActions that an assistive
  // technology performed.
  using ActionHandler = std::function<
      void(facebook::react::Tag tag, const std::string& actionName)>;

  explicit ViewAccessibility(ActionHandler onAction);
  ~ViewAccessibility();

  ViewAccessibility(const ViewAccessibility&) = delete;
  ViewAccessibility& operator=(const ViewAccessibility&) = delete;

  // Applies the view's props, and its component's content, once its
  // component view has applied them. `oldProps` is null for a view being
  // mounted.
  void updateView(
      RngtkView* view,
      const facebook::react::ViewProps& props,
      const facebook::react::ViewProps* oldProps);

  // What `widget` shows changed, as when a view in it was inserted, removed
  // or updated: the accessible views around it and the live regions take
  // their content's name again once the transaction finishes.
  void contentChanged(GtkWidget* widget);

  // Forgets a view as it is deleted.
  void removeView(facebook::react::Tag tag);

  // After a transaction: names views from their content, resolves the views
  // that label others, and announces the live regions that changed.
  void finishTransaction();

  // Forgets every view, and takes their actions from them, which run the
  // action handler: call before what it runs on goes.
  void clear();

 private:
  struct Element;

  // The name of what `widget` holds, as iOS's RCTRecursiveAccessibilityLabel
  // finds it: the labels and text of the views in it, or of their content,
  // without the hidden ones, separated by commas.
  std::string contentName(GtkWidget* widget) const;
  // The view's accessibilityActions, and activate for a focusable view or
  // link, as actions of its widget, which GTK lists to assistive technologies.
  void updateActions(
      Element& element,
      const facebook::react::ViewProps& props,
      GtkAccessibleRole role);
  void resolveLabelledBy(Element& element);
  // GTK names a widget by what labels it before its label, as ARIA does, so a
  // name replaces what the widget says labels it, as a GtkButton says its
  // label does, unless the view's props say what labels it. Without one, the
  // widget keeps the name it gives itself.
  static void setName(Element& element, const std::string& name);
  void removeActions(Element& element);

  ActionHandler onAction_;
  std::unordered_map<facebook::react::Tag, Element> elements_;
  // Views whose content changed in this transaction.
  std::unordered_set<facebook::react::Tag> staleContent_;
  // Whether a view's nativeID or labelledBy changed in this transaction.
  bool labelsChanged_{false};
};

} // namespace rngtk
