#pragma once

// TextInputs shown in GTK's entries, and in widgets like them that packages
// add, such as libadwaita's entry rows. Part of the host's public API,
// versioned with the platform.

#include <gtk/gtk.h>
#include <react/renderer/components/iostextinput/TextInputProps.h>
#include <react/renderer/components/textinput/BaseTextInputShadowNode.h>
#include <react/renderer/components/textinput/TextInputEventEmitter.h>
#include <react/renderer/components/textinput/TextInputState.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <rngtk/ComponentRegistry.h>
#include <rngtk/SizedByGtk.h>

#include <memory>

namespace rngtk {

// A widget that shows a single-line TextInput with the frame, height and text
// of the theme, as a GtkEntry does: a GtkEditable that edits through the
// GtkText it delegates to, as GTK's entries and libadwaita's entry rows do.
struct EntryType {
  // Makes an entry, floating. Main thread only.
  GtkWidget* (*create)();
  // Shows the TextInput's placeholder, empty for none, where the entry shows
  // it, as an AdwEntryRow shows its title, and describes it to assistive
  // technologies. Null for the GtkText's own placeholder.
  void (*setPlaceholder)(GtkWidget* entry, const char* placeholder) = nullptr;
  // Whether the entry hides its text, and shows it as it chooses, as a
  // GtkPasswordEntry does with its peek icon, whatever secureTextEntry says.
  bool hidesText = false;
  // Whether its GtkText, rather than the entry, is what describes it to
  // assistive technologies as a text box, as an AdwEntryRow is a list's row.
  bool isTextBoxItsText = false;
  // Whether a container widget holds the entry itself rather than the view,
  // as a list box holds rows, which must be its own children: the entry is
  // then what the container holds in the view's place (containerChildOf),
  // and the view shows nothing.
  bool heldByContainer = false;
};

// An entry's state: what a TextInput's is (TextInputState), which
// BaseTextInputShadowNode makes from one, with what GTK says of the entry's
// size (<rngtk/SizedByGtk.h>), which EntryShadowNode keeps.
struct EntryState {
  EntryState() = default;
  // Implicit, as BaseTextInputShadowNode sets its state from one.
  EntryState(facebook::react::TextInputState state)
      : attributedStringBox(std::move(state.attributedStringBox)),
        reactTreeAttributedString(std::move(state.reactTreeAttributedString)),
        paragraphAttributes(std::move(state.paragraphAttributes)),
        mostRecentEventCount(state.mostRecentEventCount) {}

  facebook::react::AttributedStringBox attributedStringBox;
  facebook::react::AttributedString reactTreeAttributedString{};
  facebook::react::ParagraphAttributes paragraphAttributes;
  int64_t mostRecentEventCount{0};
  SizedByGtkState sizedByGtk;
};

// A TextInput whose widget is an entry. It is what TextInput's shadow node
// is, except for its size, which GTK decides (SizedByGtkNode): an entry a
// view holds measures as GTK measures it there, the same whatever its text,
// or, until GTK has, as such an entry does out of any window, which addEntry
// sets; one a container holds is where GTK places it.
template <const char* concreteComponentName>
class EntryShadowNode final
    : public SizedByGtkNode<facebook::react::BaseTextInputShadowNode<
          concreteComponentName,
          facebook::react::TextInputProps,
          facebook::react::TextInputEventEmitter,
          EntryState>> {
  using Base = SizedByGtkNode<facebook::react::BaseTextInputShadowNode<
      concreteComponentName,
      facebook::react::TextInputProps,
      facebook::react::TextInputEventEmitter,
      EntryState>>;

 public:
  using Base::Base;

  void layout(facebook::react::LayoutContext layoutContext) override {
    const auto sizedByGtk = this->getStateData().sizedByGtk;
    const auto state = this->state_;
    Base::layout(layoutContext);
    // BaseTextInputShadowNode makes a new state as the text from React
    // changes, from a TextInputState: it keeps what GTK said, and stays a
    // state SizedByGtk can report into.
    if (this->state_ != state) {
      this->state_ =
          std::make_shared<const SizedByGtkConcreteState<EntryState>>(
              std::make_shared<const EntryState>(
                  withSizedByGtk(this->getStateData(), sizedByGtk)),
              *this->state_);
    }
  }
};

// As iOS's TextInputComponentDescriptor, with states SizedByGtk reports into.
template <const char* concreteComponentName>
class EntryComponentDescriptor final
    : public SizedByGtkComponentDescriptor<
          EntryShadowNode<concreteComponentName>> {
  using Base =
      SizedByGtkComponentDescriptor<EntryShadowNode<concreteComponentName>>;

 public:
  explicit EntryComponentDescriptor(
      const facebook::react::ComponentDescriptorParameters& parameters)
      : Base(parameters),
        textLayoutManager_(
            std::make_shared<facebook::react::TextLayoutManager>(
                this->contextContainer_)) {}

 protected:
  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    Base::adopt(shadowNode);
    static_cast<EntryShadowNode<concreteComponentName>&>(shadowNode)
        .setTextLayoutManager(textLayoutManager_);
  }

 private:
  const std::shared_ptr<const facebook::react::TextLayoutManager>
      textLayoutManager_;
};

// Makes the views of a component whose TextInputs show in entries of `type`:
// TextInput's own component view, which applies its props, state and
// commands, and sends its events.
ComponentRegistry::CreateView createEntryView(
    const ComponentRegistry& registry,
    const EntryType& type);

// Adds the component `componentName`: a TextInput that shows in an entry of
// `type`, with TextInput's props, events and commands. JavaScript shows a
// TextInput in it with `entryComponent` (`@react-native-gtk/gtk/entry`).
template <const char* componentName>
void addEntry(ComponentRegistry& registry, const EntryType& type) {
  EntryShadowNode<componentName>::setDefaultSize(
      naturalSizeOutOfWindow(type.create()));
  registry.add<EntryComponentDescriptor<componentName>>(
      createEntryView(registry, type));
}

} // namespace rngtk
