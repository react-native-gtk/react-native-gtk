#include "runtime/TurboModuleManager.h"

#include <react/nativemodule/defaults/DefaultTurboModules.h>

namespace rngtk {

using namespace facebook::react;

TurboModuleManager::TurboModuleManager(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<const ContextContainer> contextContainer,
    std::span<const std::unique_ptr<Package>> packages,
    InstanceModules instanceModules)
    : jsInvoker_(std::move(jsInvoker)),
      contextContainer_(std::move(contextContainer)),
      packages_(packages),
      instanceModules_(std::move(instanceModules)) {}

const std::shared_ptr<CallInvoker>& TurboModuleManager::jsInvoker() const {
  return jsInvoker_;
}

const std::shared_ptr<const ContextContainer>&
TurboModuleManager::contextContainer() const {
  return contextContainer_;
}

std::shared_ptr<TurboModule> TurboModuleManager::getTurboModule(
    const std::string& name) const {
  {
    std::scoped_lock lock(mutex_);
    if (auto module = modules_.find(name); module != modules_.end()) {
      return module->second;
    }
  }
  // Without the lock, as a module may ask for another as it is created.
  auto module = createTurboModule(name);
  if (!module) {
    return nullptr;
  }
  std::scoped_lock lock(mutex_);
  // One created meanwhile, on another thread, stays.
  return modules_.try_emplace(name, std::move(module)).first->second;
}

std::shared_ptr<TurboModule> TurboModuleManager::createTurboModule(
    const std::string& name) const {
  if (auto module = instanceModules_(name, *this)) {
    return module;
  }
  for (const auto& package : packages_) {
    if (auto module = package->getTurboModule(name, *this)) {
      return module;
    }
  }
  return DefaultTurboModules::getTurboModule(name, jsInvoker_);
}

} // namespace rngtk
