#pragma once

// Where packages add their components (Package::registerComponents). Part of
// the host's public API, versioned with the platform.

#include <react/renderer/componentregistry/ComponentDescriptorProvider.h>
#include <react/utils/ContextContainer.h>
#include <rngtk/ComponentView.h>

#include <functional>
#include <memory>

namespace rngtk {

// The components the host knows: each one's descriptor, for React Native's
// shadow tree, and the view that shows its instances in GTK, if it needs more
// than a plain view, as iOS's RCTComponentViewFactory registers component
// view classes. Main thread only.
class ComponentRegistry {
 public:
  using CreateView =
      std::function<std::shared_ptr<ComponentView>(RngtkView* view)>;

  // Adds the component `Descriptor` describes, such as a codegen
  // component's descriptor, with `createView` making the view of each
  // instance, or a plain view without it. Its views' widgets are of
  // `viewType`, RngtkView or a type derived from it.
  template <typename Descriptor>
  void add(CreateView createView = nullptr, GType viewType = RNGTK_TYPE_VIEW) {
    add(facebook::react::concreteComponentDescriptorProvider<Descriptor>(),
        std::move(createView),
        viewType);
  }

  // Adds the component `provider` describes. A name registered already stays
  // as it is, with an error.
  virtual void add(
      facebook::react::ComponentDescriptorProvider provider,
      CreateView createView,
      GType viewType) = 0;

  // What the host shares with component views, as React Native's C++ shares
  // it with component descriptors, such as the default font family.
  virtual const std::shared_ptr<const facebook::react::ContextContainer>&
  contextContainer() const = 0;

 protected:
  ~ComponentRegistry() = default;
};

} // namespace rngtk
