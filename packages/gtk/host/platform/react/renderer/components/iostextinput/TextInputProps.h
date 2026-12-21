#pragma once

// The GTK platform's TextInput props: iOS's traits, as gtk takes TextInput's
// iOS path (TextInput.gtk.js), and `undoEnabled`, GTK's own. They replace
// ReactCommon's iOS props, which can't be extended, under their name, so that
// ReactCommon's iOS shadow node and component descriptor take them; the build
// puts this directory on the include path ahead of ReactCommon's iOS flavor.

#include <react/renderer/components/iostextinput/primitives.h>
#include <react/renderer/components/textinput/BaseTextInputProps.h>
#include <react/renderer/core/PropsParserContext.h>
#include <react/renderer/core/RawProps.h>

namespace facebook::react {

class TextInputProps final : public BaseTextInputProps {
 public:
  TextInputProps() = default;
  TextInputProps(
      const PropsParserContext& context,
      const TextInputProps& sourceProps,
      const RawProps& rawProps);

  const TextInputTraits traits{};
  // Whether the editor keeps its own undo history, and undoes with Ctrl+Z.
  bool undoEnabled{true};
};

} // namespace facebook::react
