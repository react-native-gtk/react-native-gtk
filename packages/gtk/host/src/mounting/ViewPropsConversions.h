#pragma once

#include "mounting/ViewDrawing.h"

#include <gsk/gsk.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/LayoutMetrics.h>
#include <react/renderer/graphics/Color.h>

namespace rngtk {

// `color`, or `undefinedColor` when it is not set.
GdkRGBA toGdkRGBA(
    const facebook::react::SharedColor& color,
    GdkRGBA undefinedColor);

// React Native's cursors are CSS's, whose names GTK uses. Null shows the
// parent's cursor.
const char* cursorName(facebook::react::Cursor cursor);

// How a view draws, from the props and layout every view has.
ViewStyle resolveViewStyle(
    const facebook::react::ViewProps& props,
    const facebook::react::LayoutMetrics& layout);

// The view's transform, from its top left corner, as React Native resolves
// it (BaseViewProps::resolveTransform). Null for none.
GskTransform* resolveViewTransform(
    const facebook::react::ViewProps& props,
    const facebook::react::LayoutMetrics& layout);

} // namespace rngtk
