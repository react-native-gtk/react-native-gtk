#pragma once

// Which view a touch or the pointer is over, as Android's TouchTargetHelper
// finds it.

#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/graphics/Point.h>
#include <rngtk/View.h>

#include <optional>

namespace rngtk {

struct HitTestResult {
  facebook::react::Tag tag;
  // The point in the coordinates of the view that was hit.
  facebook::react::Point point;
};

// Finds the view under `point`, given in `view`'s coordinates, as React Native
// does: the topmost child wins, pointerEvents can exclude a view or its
// children, children outside their parent are hit unless it clips them, and
// transforms apply. Looks for views inside the GTK widgets components add
// too, such as a ScrollView's content container, with its scroll offset.
std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point);

} // namespace rngtk
