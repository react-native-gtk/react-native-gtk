#include "components/CorePackage.h"

#include "WindowState.h"
#include "components/ActivityIndicatorComponentView.h"
#include "components/ImageComponentView.h"
#include "components/ModalHostViewComponentView.h"
#include "components/ParagraphComponentView.h"
#include "components/ScrollViewComponentView.h"
#include "components/SwitchComponentView.h"
#include "components/SwitchShadowNode.h"
#include "components/TextInputComponentView.h"

#include <react/renderer/components/FBReactNativeSpec/ComponentDescriptors.h>
#include <react/renderer/components/image/ImageComponentDescriptor.h>
#include <react/renderer/components/iostextinput/TextInputComponentDescriptor.h>
#include <react/renderer/components/modal/ModalHostViewComponentDescriptor.h>
#include <react/renderer/components/scrollview/ScrollViewComponentDescriptor.h>
#include <react/renderer/components/text/ParagraphComponentDescriptor.h>
#include <react/renderer/components/text/RawTextComponentDescriptor.h>
#include <react/renderer/components/text/TextComponentDescriptor.h>
#include <react/renderer/components/view/ViewComponentDescriptor.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// React Native's core components, as Android's MainReactPackage provides
// them, through the API every package uses: their views take what they need
// from the host's context container.
class CorePackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/gtk";
  }

  void registerComponents(ComponentRegistry& registry) override;
};

void CorePackage::registerComponents(ComponentRegistry& registry) {
  const auto& contextContainer = registry.contextContainer();
  auto textLayoutManager =
      std::make_shared<const TextLayoutManager>(contextContainer);
  auto windowState = contextContainer->at<std::shared_ptr<const WindowState>>(
      WindowState::kContextContainerKey);
  registry.add<ActivityIndicatorViewComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ActivityIndicatorComponentView>(view);
  });
  registry.add<ImageComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ImageComponentView>(view);
  });
  registry.add<ModalHostViewComponentDescriptor>(
      [windowState](RngtkView* view) {
        auto componentView =
            std::make_shared<ModalHostViewComponentView>(view, windowState);
        // It lays its content out at the window's size.
        windowState->addObserver(componentView);
        return componentView;
      });
  registry.add<ParagraphComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ParagraphComponentView>(view);
  });
  registry.add<RawTextComponentDescriptor>();
  registry.add<ScrollViewComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ScrollViewComponentView>(view);
  });
  // What a Switch measures as until GTK has measured its own.
  SwitchShadowNode::setDefaultSize(SwitchComponentView::naturalSize());
  registry.add<SwitchComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<SwitchComponentView>(view);
  });
  registry.add<TextComponentDescriptor>();
  registry.add<TextInputComponentDescriptor>(
      [textLayoutManager, windowState](RngtkView* view) {
        return std::make_shared<TextInputComponentView>(
            view, textLayoutManager, windowState);
      });
  registry.add<ViewComponentDescriptor>();
}

} // namespace

std::unique_ptr<Package> createCorePackage() {
  return std::make_unique<CorePackage>();
}

} // namespace rngtk
