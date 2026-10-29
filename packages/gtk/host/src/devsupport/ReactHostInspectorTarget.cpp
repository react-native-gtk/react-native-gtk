#include "devsupport/ReactHostInspectorTarget.h"

#include "runtime/MainThread.h"

#include <cxxreact/ReactNativeVersion.h>
#include <jsinspector-modern/InspectorInterfaces.h>

#include <memory>

namespace rngtk {

using namespace facebook::react::jsinspector_modern;

namespace {

std::string reactNativeVersion() {
  const auto& version = facebook::react::ReactNativeVersion;
  auto result = std::to_string(version.Major) + "." +
      std::to_string(version.Minor) + "." + std::to_string(version.Patch);
  if (!version.Prerelease.empty()) {
    result += "-" + std::string(version.Prerelease);
  }
  return result;
}

} // namespace

ReactHostInspectorTarget::ReactHostInspectorTarget(
    std::string appName,
    std::string title,
    std::shared_ptr<DevUI> devUI,
    std::function<void()> reload)
    : appName_(std::move(appName)),
      title_(std::move(title)),
      devUI_(std::move(devUI)),
      reload_(std::move(reload)),
      target_(
          HostTarget::create(
              *this,
              [](std::function<void()>&& callback) {
                runOnMainThread(std::move(callback));
              })),
      pageId_(
          getInspectorInstance().addPage(
              "React Native Bridgeless",
              /*vm=*/"",
              [weakTarget = std::weak_ptr(target_)](
                  std::unique_ptr<IRemoteConnection> remote)
                  -> std::unique_ptr<ILocalConnection> {
                if (auto target = weakTarget.lock()) {
                  return target->connect(std::move(remote));
                }
                // The target is going: rejects the connection.
                return nullptr;
              },
              {.nativePageReloads = true})) {}

ReactHostInspectorTarget::~ReactHostInspectorTarget() {
  // Ends the page's sessions.
  getInspectorInstance().removePage(pageId_);
  target_.reset();
}

// What DevTools shows of the app.
HostTargetMetadata ReactHostInspectorTarget::getMetadata() {
  return {
      .appDisplayName = title_,
      .appIdentifier = appName_,
      .deviceName = g_get_host_name(),
      .integrationName = "GTK Bridgeless (ReactHost)",
      .platform = "gtk",
      .reactNativeVersion = reactNativeVersion(),
  };
}

void ReactHostInspectorTarget::onReload(const PageReloadRequest& /*request*/) {
  reload_();
}

void ReactHostInspectorTarget::onSetPausedInDebuggerMessage(
    const OverlaySetPausedInDebuggerMessageRequest& request) {
  if (!request.message) {
    devUI_->hideDebuggerOverlay();
    return;
  }
  devUI_->showDebuggerOverlay([weakTarget = std::weak_ptr(target_)] {
    if (auto target = weakTarget.lock()) {
      target->sendCommand(HostCommand::DebuggerResume);
    }
  });
}

} // namespace rngtk
