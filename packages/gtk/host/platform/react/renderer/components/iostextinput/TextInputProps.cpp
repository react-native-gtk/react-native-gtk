#include "TextInputProps.h"

#include <react/renderer/components/iostextinput/propsConversions.h>
#include <react/renderer/core/propsConversions.h>

namespace facebook::react {

TextInputProps::TextInputProps(
    const PropsParserContext& context,
    const TextInputProps& sourceProps,
    const RawProps& rawProps)
    : BaseTextInputProps(context, sourceProps, rawProps),
      traits(convertRawProp(context, rawProps, sourceProps.traits, {})),
      undoEnabled(convertRawProp(
          context,
          rawProps,
          "undoEnabled",
          sourceProps.undoEnabled,
          true)) {}

} // namespace facebook::react
