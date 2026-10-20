#pragma once

// The components an app knows. Part of the host's public API, versioned with
// the platform: packages add theirs (Package::registerComponents).

#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/componentregistry/ComponentDescriptorProvider.h>
#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/componentregistry/ComponentDescriptorRegistry.h>
#include <rngtk/ComponentView.h>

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

  // Adds the component `Descriptor` describes, such as a codegen
  // component's descriptor, with `createView` making the view of each
  // instance, or a plain view without it. A name registered already stays
  // as it is, with an error.
  template <typename Descriptor>
  void add(CreateView createView = nullptr) {
    const std::string name = Descriptor::ConcreteShadowNode::Name();
    if (!reserveName(name)) {
      return;
    }
    providers_->add(
        facebook::react::concreteComponentDescriptorProvider<Descriptor>());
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
  // Takes `name` for a component, unless one has it already, which it
  // reports.
  bool reserveName(const std::string& name);

  std::shared_ptr<facebook::react::ComponentDescriptorProviderRegistry>
      providers_{std::make_shared<
          facebook::react::ComponentDescriptorProviderRegistry>()};
  std::unordered_set<std::string> names_;
  std::unordered_map<std::string, CreateView> createViews_;
};

} // namespace rngtk
