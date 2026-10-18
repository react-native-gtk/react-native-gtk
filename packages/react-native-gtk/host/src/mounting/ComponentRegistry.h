#pragma once

#include "mounting/ComponentView.h"

#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/componentregistry/ComponentDescriptorProvider.h>
#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/componentregistry/ComponentDescriptorRegistry.h>

#include <functional>
#include <memory>
#include <string>
#include <string_view>
#include <unordered_map>
#include <unordered_set>

namespace rngtk {

// The components the host knows: each one's descriptor, for React Native's
// shadow tree, and the view that shows its instances in GTK, if it needs more
// than a plain view.
class ComponentRegistry {
 public:
  using CreateView =
      std::function<std::shared_ptr<ComponentView>(RngtkView* view)>;

  template <typename Descriptor>
  void add(CreateView createView = nullptr) {
    providers_->add(
        facebook::react::concreteComponentDescriptorProvider<Descriptor>());
    const std::string name = Descriptor::ConcreteShadowNode::Name();
    names_.insert(name);
    if (createView) {
      createViews_[name] = std::move(createView);
    }
  }

  // The view for an instance of `componentName`, or null for a plain view.
  std::shared_ptr<ComponentView> createView(
      std::string_view componentName,
      RngtkView* view) const;

  // Whether a component, named as JavaScript names it, is registered.
  bool hasComponent(const std::string& name) const;

  facebook::react::ComponentRegistryFactory componentRegistryFactory() const;

 private:
  std::shared_ptr<facebook::react::ComponentDescriptorProviderRegistry>
      providers_{std::make_shared<
          facebook::react::ComponentDescriptorProviderRegistry>()};
  std::unordered_set<std::string> names_;
  std::unordered_map<std::string, CreateView> createViews_;
};

} // namespace rngtk
