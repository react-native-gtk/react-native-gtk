#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char SpinnerComponentName[] = "AdwSpinner";

// A Spinner measures as its AdwSpinner, unless its style sizes it, which the
// spinner then fills.
using SpinnerShadowNode = SizedByGtkLeafShadowNode<
    SpinnerComponentName,
    facebook::react::AdwSpinnerProps,
    facebook::react::AdwSpinnerEventEmitter>;

using SpinnerComponentDescriptor =
    SizedByGtkComponentDescriptor<SpinnerShadowNode>;

// Shows a Spinner as an AdwSpinner, which spins while it is mapped.
class SpinnerComponentView : public ComponentView {
 public:
  // The natural size of an AdwSpinner out of any window, which Spinners take
  // until GTK has measured their own. Call on the main thread.
  static facebook::react::Size naturalSize();

  explicit SpinnerComponentView(RngtkView* view);
  ~SpinnerComponentView() override;

  // The AdwSpinner, which describes itself as a progress bar.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  GtkWidget* const spinner_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
