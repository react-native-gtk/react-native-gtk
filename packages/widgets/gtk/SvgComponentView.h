#pragma once

#include <gtk/gtk.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk::widgets {

// Where icons given as GResources are, as in
// packages/icons/scripts/generate.mts.
inline constexpr char kIconsResourcePath[] = "/org/reactnativegtk/icons";

// Shows GTK's own component, `packages/gtk/svg`'s spec, whose shadow node is
// codegen's: an SVG in a GtkSvgWidget, which draws it as GTK does its own
// icons: in the widget's color, at the font's weight, moving between its
// states.
class SvgComponentView : public ComponentView {
 public:
  explicit SvgComponentView(RngtkView* view);
  ~SvgComponentView() override;

  void themeColorsChanged() override {
    updateProps(props_, props_);
  }

  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  GtkSvgWidget* svg_;
  std::string source_;
  std::string icon_;
};

} // namespace rngtk::widgets
