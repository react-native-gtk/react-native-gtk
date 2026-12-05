#pragma once

#include <react/renderer/components/view/ViewProps.h>

namespace facebook::react::HostPlatformViewTraitsInitializer {

// A view with a tooltip keeps its widget, with its children in it, as one
// with a cursor does, so that the pointer over them shows it: GTK finds a
// tooltip on the widget under the pointer or the widgets it is in.
inline bool formsStackingContext(const ViewProps& props) {
  return !props.tooltip.empty();
}

// A focusable view keeps its widget, which takes the focus, as on Android.
inline bool formsView(const ViewProps& props) {
  return props.focusable;
}

inline bool isKeyboardFocusable(const ViewProps& props) {
  return props.focusable;
}

} // namespace facebook::react::HostPlatformViewTraitsInitializer
