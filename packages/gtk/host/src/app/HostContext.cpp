#include "app/HostContext.h"

#include "app/DesktopSettings.h"
#include "app/MemoryWarnings.h"
#include "app/OpenedUrls.h"
#include "app/Windows.h"
#include "blob/BlobStore.h"
#include "images/ImageLoader.h"
#include "modules/AlertModule.h"
#include "modules/AppearanceModule.h"
#include "modules/GtkWindowModule.h"
#include "modules/I18nUtil.h"

#include <react/renderer/imagemanager/GtkImageLoader.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

namespace rngtk {

using namespace facebook::react;

std::shared_ptr<const ContextContainer> createContextContainer(
    const HostContext& context) {
  auto contextContainer = std::make_shared<const ContextContainer>();
  contextContainer->insert(
      DesktopSettings::kContextContainerKey, context.desktopSettings);
  contextContainer->insert(
      TextFontsKey,
      std::shared_ptr<const TextFontsSource>(context.desktopSettings));
  contextContainer->insert(
      GtkImageLoaderKey, std::shared_ptr<GtkImageLoader>(context.imageLoader));
  contextContainer->insert(
      ImageLoader::kContextContainerKey, context.imageLoader);
  contextContainer->insert(Windows::kContextContainerKey, context.windows);
  contextContainer->insert(
      MemoryWarnings::kContextContainerKey, context.memoryWarnings);
  contextContainer->insert(GtkWindowModule::kOpenWindowKey, context.openWindow);
  contextContainer->insert(GtkWindowModule::kQuitKey, context.quit);
  contextContainer->insert(BlobStore::kContextContainerKey, context.blobs);
  contextContainer->insert(
      OpenedUrls::kContextContainerKey, context.openedUrls);
  contextContainer->insert(I18nUtil::kContextContainerKey, context.i18nUtil);
  contextContainer->insert(
      AppearanceModule::kSetColorSchemeKey, context.setColorScheme);
  contextContainer->insert(AlertModule::kShowAlertKey, context.showAlert);
  return contextContainer;
}

} // namespace rngtk
