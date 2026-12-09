#pragma once

#include "app/Windows.h"
#include "devsupport/DevUI.h"
#include "devsupport/FrameTimingsObserver.h"

#include <jsinspector-modern/HostTarget.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// The app's target for React Native DevTools, as Android's
// ReactHostInspectorTarget and iOS's RCTHost give it: the app's page in React
// Native's inspector, which each React instance registers with, and what
// DevTools asks of the host: reloading, the bar while it pauses the app, and
// the frames the active window draws while it records.
// The inspector runs it on the main thread, as iOS does. Main thread only.
class ReactHostInspectorTarget
    : public facebook::react::jsinspector_modern::HostTargetDelegate,
      public facebook::react::jsinspector_modern::HostTargetTracingDelegate {
 public:
  // `appName` and `title` name the app to DevTools; `reload` runs when
  // DevTools reloads the app.
  ReactHostInspectorTarget(
      std::string appName,
      std::string title,
      std::shared_ptr<DevUI> devUI,
      std::shared_ptr<const Windows> windows,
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
  facebook::react::jsinspector_modern::HostTargetTracingDelegate*
  getTracingDelegate() override;

  void onTracingStarted(
      facebook::react::jsinspector_modern::tracing::Mode mode,
      bool screenshotsCategoryEnabled) override;
  void onTracingStopped() override;

 private:
  std::string appName_;
  std::string title_;
  std::shared_ptr<DevUI> devUI_;
  std::shared_ptr<const Windows> windows_;
  std::function<void()> reload_;
  std::shared_ptr<facebook::react::jsinspector_modern::HostTarget> target_;
  int pageId_;
  // While DevTools records.
  std::shared_ptr<FrameTimingsObserver> frameTimings_;
};

} // namespace rngtk
