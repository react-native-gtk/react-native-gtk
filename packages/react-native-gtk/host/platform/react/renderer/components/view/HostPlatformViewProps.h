#pragma once

// The GTK platform's view props: the base ones, and `focusable`, parsed as
// Android parses it. They replace ReactCommon's platform/cxx, which has no
// `focusable`; the build puts this directory on the include path in its
// place.

#include <react/renderer/components/view/BaseViewProps.h>
#include <react/renderer/core/PropsParserContext.h>
#include <react/renderer/core/RawProps.h>

#include <functional>
#include <string>

namespace facebook::react {

class HostPlatformViewProps : public BaseViewProps {
 public:
  HostPlatformViewProps() = default;
  HostPlatformViewProps(
      const PropsParserContext& context,
      const HostPlatformViewProps& sourceProps,
      const RawProps& rawProps,
      const std::function<bool(const std::string&)>& filterObjectKeys =
          nullptr);

  void setProp(
      const PropsParserContext& context,
      RawPropsPropNameHash hash,
      const char* propName,
      const RawValue& value);

  // Whether the view can take the keyboard focus. `tabIndex` sets it too.
  bool focusable{false};
};

} // namespace facebook::react
