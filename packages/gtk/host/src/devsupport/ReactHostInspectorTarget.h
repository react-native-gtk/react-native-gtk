#pragma once

#include "devsupport/DevUI.h"

#include <jsinspector-modern/HostTarget.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// The app's target for React Native DevTools, as Android's
// ReactHostInspectorTarget and iOS's RCTHost give it: the app's page in React
// Native's inspector, which each React instance registers with, and what
// DevTools asks of the host: reloading, and the bar while it pauses the app.
// The inspector runs it on the main thread, as iOS does. Main thread only.
class ReactHostInspectorTarget
    : public facebook::react::jsinspector_modern::HostTargetDelegate {
 public:
  // `appName` and `title` name the app to DevTools; `reload` runs when
  // DevTools reloads the app.
  ReactHostInspectorTarget(
      std::string appName,
      std::string title,
      std::shared_ptr<DevUI> devUI,
      std::function<void()> reload);
  ~ReactHostInspectorTarget() override;

  facebook::react::jsinspector_modern::HostTarget* target() const {
    return target_.get();
  }

  facebook::react::jsinspector_modern::HostTargetMetadata getMetadata()
      override;
  void onReload(const PageReloadRequest& request) override;
  void onSetPausedInDebuggerMessage(
      const OverlaySetPausedInDebuggerMessageRequest& request) override;

 private:
  std::string appName_;
  std::string title_;
  std::shared_ptr<DevUI> devUI_;
  std::function<void()> reload_;
  std::shared_ptr<facebook::react::jsinspector_modern::HostTarget> target_;
  int pageId_;
};

} // namespace rngtk
