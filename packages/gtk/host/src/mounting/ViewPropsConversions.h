#pragma once

#include "mounting/ViewDrawing.h"

#include <gsk/gsk.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/LayoutMetrics.h>
#include <react/renderer/graphics/Color.h>

namespace rngtk {

using namespace facebook::react;

// `color`, or `undefinedColor` when it is not set.
GdkRGBA toGdkRGBA(const SharedColor& color, GdkRGBA undefinedColor);

// React Native's cursors are CSS's, whose names GTK uses. Null shows the
// parent's cursor.
const char* cursorName(Cursor cursor);

// How a view draws, from the props and layout every view has.
ViewStyle resolveViewStyle(const ViewProps& props, const LayoutMetrics& layout);

// The view's transform, from its top left corner, as React Native resolves
// it (BaseViewProps::resolveTransform). Null for none.
GskTransform* resolveViewTransform(
    const ViewProps& props,
    const LayoutMetrics& layout);

} // namespace rngtk
