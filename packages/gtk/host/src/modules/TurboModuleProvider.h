#pragma once

#include <ReactCommon/CallInvoker.h>
#include <ReactCommon/TurboModule.h>

#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace rngtk {

// Gives the native module of a name, or null: a package's, the host's or
// Animated's. React Native asks each provider of an instance in turn.
using TurboModuleProvider =
    std::function<std::shared_ptr<facebook::react::TurboModule>(
        const std::string& name,
        const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker)>;
using TurboModuleProviders = std::vector<TurboModuleProvider>;

} // namespace rngtk
