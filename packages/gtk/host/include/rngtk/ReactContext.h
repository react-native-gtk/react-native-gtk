#pragma once

// What a React instance's native modules get from the host. Part of the
// host's public API, versioned with the platform.

#include <ReactCommon/CallInvoker.h>
#include <ReactCommon/TurboModule.h>
#include <react/utils/ContextContainer.h>

#include <memory>
#include <string>

namespace rngtk {

// A React instance, as its native modules see it, as Android's
// ReactApplicationContext: what calls its JavaScript, what the host shares
// with it, and its other modules. A module that keeps it holds it weakly
// (weak_from_this), as the instance holds its modules. Any thread.
class ReactContext : public std::enable_shared_from_this<ReactContext> {
 public:
  virtual ~ReactContext() = default;

  // Calls the instance's JavaScript, on its thread.
  virtual const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker()
      const = 0;

  // What the host shares with the instance's modules and components, as
  // React Native's C++ shares it with its own, such as the default font
  // family.
  virtual const std::shared_ptr<const facebook::react::ContextContainer>&
  contextContainer() const = 0;

  // The instance's native module called `name`, the one JavaScript gets,
  // created if JavaScript has not asked for it yet, or null if no package
  // has it.
  virtual std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& name) const = 0;
};

} // namespace rngtk
