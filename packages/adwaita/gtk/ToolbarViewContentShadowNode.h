#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char ToolbarViewContentComponentName[] =
    "AdwToolbarViewContent";

// Lays out a toolbar view's content at the size GTK gave it, between the
// bars, as GTK, not Yoga, sizes what a toolbar view holds. Until GTK has,
// it is laid out as its style says, which fills the same space.
using ToolbarViewContentShadowNode = SizedByGtkShadowNode<
    ToolbarViewContentComponentName,
    facebook::react::AdwToolbarViewContentProps,
    facebook::react::AdwToolbarViewContentEventEmitter>;

using ToolbarViewContentComponentDescriptor =
    SizedByGtkComponentDescriptor<ToolbarViewContentShadowNode>;

} // namespace rngtk::adwaita
