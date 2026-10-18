// The native components this host supports. React Native declares
// getDefaultComponentRegistryFactory() and leaves its definition to each
// platform.

#include <react/renderer/componentregistry/ComponentDescriptorFactory.h>
#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/components/FBReactNativeSpec/ComponentDescriptors.h>
#include <react/renderer/components/image/ImageComponentDescriptor.h>
#include <react/renderer/components/iostextinput/TextInputComponentDescriptor.h>
#include <react/renderer/components/modal/ModalHostViewComponentDescriptor.h>
#include <react/renderer/components/scrollview/ScrollViewComponentDescriptor.h>
#include <react/renderer/components/switch/AppleSwitchComponentDescriptor.h>
#include <react/renderer/components/text/ParagraphComponentDescriptor.h>
#include <react/renderer/components/text/RawTextComponentDescriptor.h>
#include <react/renderer/components/text/TextComponentDescriptor.h>
#include <react/renderer/components/view/ViewComponentDescriptor.h>

namespace facebook::react {

ComponentRegistryFactory getDefaultComponentRegistryFactory() {
  return [](const EventDispatcher::Weak& eventDispatcher,
            const std::shared_ptr<const ContextContainer>& contextContainer) {
    static auto providerRegistry = [] {
      auto registry = std::make_shared<ComponentDescriptorProviderRegistry>();
      registry->add(
          concreteComponentDescriptorProvider<
              ActivityIndicatorViewComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<ImageComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<
              ModalHostViewComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<ParagraphComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<RawTextComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<ScrollViewComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<SwitchComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<TextComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<TextInputComponentDescriptor>());
      registry->add(
          concreteComponentDescriptorProvider<ViewComponentDescriptor>());
      return registry;
    }();
    return providerRegistry->createComponentDescriptorRegistry(
        {eventDispatcher, contextContainer, nullptr});
  };
}

} // namespace facebook::react
