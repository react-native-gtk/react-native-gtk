#pragma once

#include <rngtk/Package.h>
#include <rngtk/ReactContext.h>

#include <functional>
#include <memory>
#include <mutex>
#include <span>
#include <string>
#include <unordered_map>

namespace rngtk {

// Creates a React instance's native modules, once each, and keeps them, as
// Android's and iOS's TurboModuleManagers do: the React host's own for the
// instance, then the packages', in their order, then React Native's
// defaults. It is the instance's ReactContext. Any thread.
class TurboModuleManager final : public ReactContext {
 public:
  // The modules the React host provides for the instance itself, such as
  // SourceCode, which reports the script it runs.
  using TurboModulePtr = std::shared_ptr<facebook::react::TurboModule>;
  using InstanceModules = std::function<
      TurboModulePtr(const std::string& name, const ReactContext& context)>;

  // `packages` outlive the instance.
  TurboModuleManager(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const facebook::react::ContextContainer> contextContainer,
      std::span<const std::unique_ptr<Package>> packages,
      InstanceModules instanceModules);

  const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker()
      const override;
  const std::shared_ptr<const facebook::react::ContextContainer>&
  contextContainer() const override;
  std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& name) const override;

 private:
  std::shared_ptr<facebook::react::TurboModule> createTurboModule(
      const std::string& name) const;

  const std::shared_ptr<facebook::react::CallInvoker> jsInvoker_;
  const std::shared_ptr<const facebook::react::ContextContainer>
      contextContainer_;
  const std::span<const std::unique_ptr<Package>> packages_;
  const InstanceModules instanceModules_;
  mutable std::mutex mutex_;
  // The modules created, by name.
  mutable std::unordered_map<std::string, TurboModulePtr> modules_;
};

} // namespace rngtk
