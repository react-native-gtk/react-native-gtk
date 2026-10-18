#pragma once

#include "ComponentRegistry.h"

#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <memory>

namespace rngtk {

// Registers the React Native core components the host supports.
void registerBuiltInComponents(
    ComponentRegistry& registry,
    const std::shared_ptr<const facebook::react::TextLayoutManager>&
        textLayoutManager);

} // namespace rngtk
