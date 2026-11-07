#include "components/SlotComponentView.h"

#include <react/renderer/core/propsConversions.h>
#include <rngtk/Slot.h>

namespace rngtk {

using namespace facebook::react;

const char SlotComponentName[] = "GtkSlot";

SlotProps::SlotProps(
    const PropsParserContext& context,
    const SlotProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      name(convertRawProp(
          context,
          rawProps,
          "name",
          sourceProps.name,
          std::string{})) {}

void SlotComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

std::optional<std::string> slotName(RngtkView* view) {
  const auto* slot = dynamic_cast<SlotComponentView*>(componentViewOf(view));
  return slot != nullptr ? std::optional(slot->name()) : std::nullopt;
}

std::vector<RngtkView*> slotsNamed(
    const std::vector<RngtkView*>& children,
    std::string_view name) {
  std::vector<RngtkView*> slots;
  for (RngtkView* child : children) {
    if (slotName(child) == name) {
      slots.push_back(child);
    }
  }
  return slots;
}

} // namespace rngtk
