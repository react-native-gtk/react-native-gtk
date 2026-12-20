#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char ProgressBarComponentName[] = "GtkProgressBar";

// A ProgressBar measures as its GtkProgressBar: as tall as GTK makes it for
// the width it has, the bar and its text, as wide as its parent lays it out.
using ProgressBarShadowNode = SizedByGtkLeafShadowNode<
    ProgressBarComponentName,
    facebook::react::GtkProgressBarProps,
    facebook::react::GtkProgressBarEventEmitter>;

using ProgressBarComponentDescriptor =
    SizedByGtkComponentDescriptor<ProgressBarShadowNode>;

// Shows a ProgressBar as a GtkProgressBar, which draws its fraction and its
// text.
class ProgressBarComponentView : public ComponentView {
 public:
  explicit ProgressBarComponentView(RngtkView* view);
  ~ProgressBarComponentView() override;

  // The GtkProgressBar, which describes itself as a progress bar, with its
  // fraction as its value.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  GtkProgressBar* const progressBar_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
