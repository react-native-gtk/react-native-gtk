#pragma once

#include <rngtk/ComponentView.h>
#include <rngtk/TitleBar.h>

namespace rngtk {

// Shows GTK's own component, `packages/gtk/title-bar`'s spec, whose shadow
// node is codegen's: a view that asks its window's title bar to hide, or to
// show, while it shows (TitleBarRequest), as React Native's StatusBar asks of
// the status bar. A TitleBar in a page a stack keeps, but doesn't show, asks
// nothing. Main thread only.
class TitleBarComponentView : public ComponentView {
 public:
  explicit TitleBarComponentView(RngtkView* view);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  TitleBarRequest request_;
};

} // namespace rngtk
