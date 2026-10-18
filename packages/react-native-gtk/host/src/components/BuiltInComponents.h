#pragma once

#include "mounting/ComponentRegistry.h"

#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <memory>

namespace rngtk {

// Registers the React Native core components the host supports, whose views
// take what they need from the host's context container.
void registerBuiltInComponents(
    ComponentRegistry& registry,
    const std::shared_ptr<const facebook::react::ContextContainer>&
        contextContainer);

} // namespace rngtk
