#include <rngtk/ComponentRegistry.h>

#include <glog/logging.h>
#include <react/renderer/componentregistry/componentNameByReactViewName.h>

namespace rngtk {

bool ComponentRegistry::reserveName(const std::string& name) {
  if (!names_.insert(name).second) {
    LOG(ERROR) << "The component " << name
               << " is registered twice; the first registration stays.";
    return false;
  }
  return true;
}

std::shared_ptr<ComponentView> ComponentRegistry::createView(
    std::string_view componentName,
    RngtkView* view) const {
  auto createView = createViews_.find(std::string(componentName));
  return createView != createViews_.end() ? createView->second(view) : nullptr;
}

bool ComponentRegistry::hasComponent(const std::string& name) const {
  // JavaScript may use a component's legacy name, such as RCTView.
  return names_.contains(facebook::react::componentNameByReactViewName(name));
}

facebook::react::ComponentRegistryFactory
ComponentRegistry::componentRegistryFactory() const {
  return [providers = providers_](
             const facebook::react::EventDispatcher::Weak& eventDispatcher,
             const std::shared_ptr<const facebook::react::ContextContainer>&
                 contextContainer) {
    return providers->createComponentDescriptorRegistry(
        {eventDispatcher, contextContainer, nullptr});
  };
}

} // namespace rngtk
