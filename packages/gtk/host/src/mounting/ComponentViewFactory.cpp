#include "mounting/ComponentViewFactory.h"

#include <glog/logging.h>
#include <react/renderer/componentregistry/componentNameByReactViewName.h>

namespace rngtk {

using namespace facebook::react;

ComponentViewFactory::ComponentViewFactory(
    std::shared_ptr<const ContextContainer> contextContainer)
    : contextContainer_(std::move(contextContainer)) {}

void ComponentViewFactory::add(
    ComponentDescriptorProvider provider,
    CreateView createView,
    GType viewType) {
  const std::string name = provider.name;
  if (!names_.insert(name).second) {
    LOG(ERROR) << "The component " << name
               << " is registered twice; the first registration stays.";
    return;
  }
  providers_->add(std::move(provider));
  if (createView) {
    createViews_[name] = std::move(createView);
  }
  if (viewType != RNGTK_TYPE_VIEW) {
    viewTypes_[name] = viewType;
  }
}

GType ComponentViewFactory::viewType(std::string_view componentName) const {
  auto viewType = viewTypes_.find(std::string(componentName));
  return viewType != viewTypes_.end() ? viewType->second : RNGTK_TYPE_VIEW;
}

const std::shared_ptr<const ContextContainer>&
ComponentViewFactory::contextContainer() const {
  return contextContainer_;
}

std::shared_ptr<ComponentView> ComponentViewFactory::createView(
    std::string_view componentName,
    RngtkView* view) const {
  auto createView = createViews_.find(std::string(componentName));
  return createView != createViews_.end() ? createView->second(view) : nullptr;
}

bool ComponentViewFactory::hasComponent(const std::string& name) const {
  // JavaScript may use a component's legacy name, such as RCTView.
  return names_.contains(componentNameByReactViewName(name));
}

ComponentRegistryFactory ComponentViewFactory::componentRegistryFactory()
    const {
  return [providers = providers_](
             const EventDispatcher::Weak& eventDispatcher,
             const std::shared_ptr<const ContextContainer>& contextContainer) {
    return providers->createComponentDescriptorRegistry(
        {eventDispatcher, contextContainer, nullptr});
  };
}

} // namespace rngtk
