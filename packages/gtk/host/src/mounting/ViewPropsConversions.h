#pragma once

#include "mounting/ViewDrawing.h"

#include <React/Graphics.h>
#include <React/RendererCore.h>
#include <React/View.h>
#include <gsk/gsk.h>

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

// The widths of the borders the view draws, on its sides, as the layout has
// them, without what a component adds to them in its layout.
facebook::react::BorderWidths resolveBorderWidths(
    const facebook::react::ViewProps& props,
    const facebook::react::LayoutMetrics& layout);

// The view's transform, from its top left corner, as React Native resolves
// it (BaseViewProps::resolveTransform). Null for none.
GskTransform* resolveViewTransform(
    const facebook::react::ViewProps& props,
    const facebook::react::LayoutMetrics& layout);

} // namespace rngtk
