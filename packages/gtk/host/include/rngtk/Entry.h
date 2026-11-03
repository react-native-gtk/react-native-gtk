#pragma once

// TextInputs shown in GTK's entries, and in widgets like them that packages
// add, such as libadwaita's entry rows. Part of the host's public API,
// versioned with the platform.

#include <gtk/gtk.h>
#include <react/renderer/components/iostextinput/TextInputProps.h>
#include <react/renderer/components/textinput/BaseTextInputShadowNode.h>
#include <react/renderer/components/textinput/TextInputEventEmitter.h>
#include <react/renderer/components/textinput/TextInputState.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <rngtk/ComponentRegistry.h>

#include <atomic>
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
  // then the component view's containerChild, and the view shows nothing.
  bool heldByContainer = false;
};

// A TextInput whose widget is an entry. It is what TextInput's shadow node
// is, except for its size: as an entry's is, the same whatever its text,
// which addEntry sets on the main thread, the only one GTK widgets can be
// measured on, before surfaces start.
template <const char* concreteComponentName>
class EntryShadowNode final : public facebook::react::BaseTextInputShadowNode<
                                  concreteComponentName,
                                  facebook::react::TextInputProps,
                                  facebook::react::TextInputEventEmitter,
                                  facebook::react::TextInputState> {
  using Base = facebook::react::BaseTextInputShadowNode<
      concreteComponentName,
      facebook::react::TextInputProps,
      facebook::react::TextInputEventEmitter,
      facebook::react::TextInputState>;

 public:
  using Base::Base;

  static void setNaturalSize(facebook::react::Size size) {
    naturalSize_ = size;
  }

 protected:
  facebook::react::Size measureContent(
      const facebook::react::LayoutContext& /*layoutContext*/,
      const facebook::react::LayoutConstraints& layoutConstraints)
      const override {
    return layoutConstraints.clamp(naturalSize_.load());
  }

 private:
  // Set on the main thread, read on the JavaScript thread.
  static inline std::atomic<facebook::react::Size> naturalSize_;
};

// As iOS's TextInputComponentDescriptor.
template <const char* concreteComponentName>
class EntryComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<
          EntryShadowNode<concreteComponentName>> {
  using Base = facebook::react::ConcreteComponentDescriptor<
      EntryShadowNode<concreteComponentName>>;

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

// The natural size of an entry of `type` out of any window, which every such
// entry has. Main thread only.
facebook::react::Size entryNaturalSize(const EntryType& type);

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
  EntryShadowNode<componentName>::setNaturalSize(entryNaturalSize(type));
  registry.add<EntryComponentDescriptor<componentName>>(
      createEntryView(registry, type));
}

} // namespace rngtk
