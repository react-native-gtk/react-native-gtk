#include "devsupport/DevSupportManager.h"

#include <glog/logging.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// What release builds do while developing: nothing, as Android's
// ReleaseDevSupportManager. They run the bundle file, and a fatal JavaScript
// error ends them, as Android's and iOS's release builds crash on it.
class ReleaseDevSupportManager final : public DevSupportManager {
 public:
  std::optional<std::string> devServerAddress() const override {
    return std::nullopt;
  }

  void attach(const std::shared_ptr<ReactHost>& /*host*/) override {}

  jsinspector_modern::HostTarget* inspectorTarget() const override {
    return nullptr;
  }

  void downloadScript(
      std::function<void(std::optional<Script> script)> done) override {
    done(std::nullopt);
  }

  void onScriptLoaded(ReactInstance& /*instance*/) override {}

  TurboModuleManager::InstanceModules onInstanceCreated() override {
    return [](const std::string& /*name*/, const ReactContext& /*context*/) {
      return nullptr;
    };
  }

  void onInstanceDetached() override {}

  void handleJsError(const JsErrorHandler::ProcessedError& error) override {
    if (error.isFatal) {
      LOG(FATAL) << "Unhandled JavaScript error: " << error;
    }
    LOG(ERROR) << error;
  }

  void onAppLoaded(ReactSurface& /*surface*/) override {}
};

} // namespace

std::shared_ptr<DevSupportManager> createDevSupportManager(
    DevSupportManager::Params /*params*/) {
  return std::make_shared<ReleaseDevSupportManager>();
}

} // namespace rngtk
