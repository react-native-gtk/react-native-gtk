#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/graphics/Color.h>
#include <rngtk/ComponentView.h>

#include <string>

namespace rngtk {

// GTK's own component: `packages/gtk/svg`'s spec, which React Native's specs
// have no counterpart for.
class SvgProps final : public facebook::react::ViewProps {
 public:
  SvgProps() = default;
  SvgProps(
      const facebook::react::PropsParserContext& context,
      const SvgProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  std::string source;
  std::string icon;
  int svgState{0};
  facebook::react::SharedColor color;
};

extern const char SvgComponentName[];

// Where icons given as GResources are, as in
// packages/icons/scripts/generate.mts.
inline constexpr char kIconsResourcePath[] = "/org/reactnativegtk/icons";

using SvgShadowNode =
    facebook::react::ConcreteViewShadowNode<SvgComponentName, SvgProps>;
using SvgComponentDescriptor =
    facebook::react::ConcreteComponentDescriptor<SvgShadowNode>;

// Shows an SVG in a GtkSvgWidget, which draws it as GTK does its own icons: in
// the widget's color, at the font's weight, moving between its states.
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

} // namespace rngtk
