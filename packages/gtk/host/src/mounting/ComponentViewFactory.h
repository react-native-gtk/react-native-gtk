#pragma once

#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <rngtk/ComponentRegistry.h>

#include <memory>
#include <string>
#include <string_view>
#include <unordered_map>
#include <unordered_set>

namespace rngtk {

// The components the packages register, as iOS's RCTComponentViewFactory
// keeps them: their descriptors, which React Native's scheduler creates its
// component descriptor registry from, and the views the mounting manager
// creates for their instances. Main thread only, but for the descriptors of
// components no package registers, which React Native asks for on any
// thread.
class ComponentViewFactory final : public ComponentRegistry {
 public:
  // `contextContainer` is the host's, which component views share.
  explicit ComponentViewFactory(
      std::shared_ptr<const facebook::react::ContextContainer>
          contextContainer);

  void add(
      facebook::react::ComponentDescriptorProvider provider,
      CreateView createView,
      GType viewType) override;
  const std::shared_ptr<const facebook::react::ContextContainer>&
  contextContainer() const override;

  // The type of the widget of an instance of `componentName`.
  GType viewType(std::string_view componentName) const;

  // The view for an instance of `componentName`, or null for a plain view.
  // A component no package registers has UnimplementedView's.
  std::shared_ptr<ComponentView> createView(
      std::string_view componentName,
      RngtkView* view) const;

  // Whether a component, named as JavaScript names it, is registered.
  bool hasComponent(const std::string& name) const;

  facebook::react::ComponentRegistryFactory componentRegistryFactory() const;

 private:
  const std::shared_ptr<const facebook::react::ContextContainer>
      contextContainer_;
  std::shared_ptr<facebook::react::ComponentDescriptorProviderRegistry>
      providers_{std::make_shared<
          facebook::react::ComponentDescriptorProviderRegistry>()};
  std::unordered_set<std::string> names_;
  std::unordered_map<std::string, CreateView> createViews_;
  std::unordered_map<std::string, GType> viewTypes_;
};

} // namespace rngtk
