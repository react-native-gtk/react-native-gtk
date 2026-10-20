#pragma once

#include <react/renderer/components/view/ViewProps.h>

namespace facebook::react::HostPlatformViewTraitsInitializer {

inline bool formsStackingContext(const ViewProps& /*props*/) {
  return false;
}

// A focusable view keeps its widget, which takes the focus, as on Android.
inline bool formsView(const ViewProps& props) {
  return props.focusable;
}

inline bool isKeyboardFocusable(const ViewProps& props) {
  return props.focusable;
}

} // namespace facebook::react::HostPlatformViewTraitsInitializer
