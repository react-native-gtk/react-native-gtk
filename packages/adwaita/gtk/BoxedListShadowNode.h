#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char BoxedListComponentName[] = "AdwBoxedList";

// Lays out a BoxedList as tall as GTK measures its list box for its width,
// which its style or its parent gives it, while React Native lays out its
// rows, which GTK places, for what their layout gives them, as a TextInput's
// text.
using BoxedListShadowNode = SizedByGtkShadowNode<
    BoxedListComponentName,
    facebook::react::AdwBoxedListProps,
    facebook::react::AdwBoxedListEventEmitter>;

using BoxedListComponentDescriptor =
    SizedByGtkComponentDescriptor<BoxedListShadowNode>;

} // namespace rngtk::adwaita
