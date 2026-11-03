#pragma once

// How a component shows its instances in GTK. Part of the host's public API,
// versioned with the platform: the built-in components use it, as native
// packages do.

#include <folly/dynamic.h>
#include <gtk/gtk.h>
#include <react/renderer/components/view/TouchEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/EventEmitter.h>
#include <react/renderer/core/LayoutMetrics.h>
#include <react/renderer/core/Props.h>
#include <react/renderer/core/State.h>
#include <react/renderer/mounting/MountingTransaction.h>
#include <react/renderer/mounting/ShadowView.h>
#include <rngtk/View.h>

#include <cstdint>
#include <string>

namespace rngtk {

class GtkMountingManager;

// Shows one instance of a component in GTK, as iOS's RCTComponentViewProtocol
// and Android's ViewManager do. Every instance has a view (RngtkView), which
// the mounting manager lays out and styles as any view; a component view adds
// the component's content to it: a GTK widget through setViewNativeChild, or
// drawing in snapshotContent. Main thread only.
class ComponentView {
 public:
  // The parts of a view that a mount changes, as iOS's
  // RNComponentViewUpdateMask.
  using UpdateMask = std::uint8_t;
  static constexpr UpdateMask kUpdateMaskNone = 0;
  static constexpr UpdateMask kUpdateMaskProps = 1 << 0;
  static constexpr UpdateMask kUpdateMaskEventEmitter = 1 << 1;
  static constexpr UpdateMask kUpdateMaskState = 1 << 2;
  static constexpr UpdateMask kUpdateMaskLayoutMetrics = 1 << 3;

  explicit ComponentView(RngtkView* view);
  virtual ~ComponentView();

  ComponentView(const ComponentView&) = delete;
  ComponentView& operator=(const ComponentView&) = delete;

  // A command JavaScript dispatches to the view, such as TextInput's focus.
  virtual void handleCommand(
      const std::string& commandName,
      const folly::dynamic& args);

  // Where the component's React children go. By default, in its view, at the
  // frames React Native computed. A container widget puts them in its own
  // slots instead.
  virtual void mountChild(RngtkView* child, int index);
  virtual void unmountChild(RngtkView* child, int index);

  // The GTK widget a container widget holds in the view's place, for a
  // component that must be the container's own child, as a list box's rows
  // must be: null, by default, for the view. Such a component shows itself in
  // that widget alone, and its view stays out of GTK's tree. Containers that
  // hold such components ask for it in mountChild.
  virtual GtkWidget* containerChild() const {
    return nullptr;
  }

  // Where a touch or the pointer at `point`, in the view's coordinates,
  // sends its events, as iOS's touchEventEmitterAtPoint: the view's own event
  // emitter, unless a part of the component has its own, as a nested Text in
  // a paragraph does. Null for none.
  virtual facebook::react::SharedTouchEventEmitter touchEventEmitterAtPoint(
      facebook::react::Point point) const;

  // What a focused view's activation, as Enter's, sends its click to: the
  // view's own event emitter, unless a part of the component has the keyboard,
  // as a nested Text in a paragraph may.
  virtual facebook::react::EventEmitter::Shared activationEventEmitter() const;

  // Whether the view takes the keyboard focus whatever its focusable prop, as
  // text that can be selected does, as on Android. False by default.
  virtual bool takesKeyboardFocus() const {
    return false;
  }

  // What describes the view to assistive technologies, as iOS's
  // accessibilityElement: the view, which takes its role, state and value
  // from its props, or a GTK widget showing the component, such as a
  // GtkSwitch, which describes its own, and takes its label and description
  // from them.
  virtual GtkAccessible* accessibilityElement() const;

  // A theme color changed (PlatformColor): the component shows the new values
  // of what it uses. What the view itself draws, its manager applies.
  virtual void themeColorsChanged() {}

  // Whether the component shows the view's transform itself, so the view takes
  // none. False by default.
  virtual bool showsTransformItself(
      const facebook::react::ViewProps& /*props*/) const {
    return false;
  }

  // The view's role without a role prop: GTK_ACCESSIBLE_ROLE_GENERIC, a plain
  // container, by default, as a paragraph's is a label.
  virtual GtkAccessibleRole accessibleRole() const;

  // The component's content as text, as a paragraph's is its text: the
  // view's name without a label, and part of the name of an accessible view
  // around it. Empty for none.
  virtual std::string accessibilityText() const;

 protected:
  // Each runs when a mount changes that part of the view, with the mount's
  // old value: null, or EmptyLayoutMetrics, when the view is mounted, as it is
  // again when it moves. While updateProps and updateLayoutMetrics run,
  // props_ and layoutMetrics_ still hold what was applied before, as iOS's
  // component views keep theirs until they call super; eventEmitter_ is
  // already the new one.
  virtual void updateProps(
      const facebook::react::Props::Shared& /*props*/,
      const facebook::react::Props::Shared& /*oldProps*/) {}
  virtual void updateState(
      const facebook::react::State::Shared& /*state*/,
      const facebook::react::State::Shared& /*oldState*/) {}
  virtual void updateLayoutMetrics(
      const facebook::react::LayoutMetrics& /*layoutMetrics*/,
      const facebook::react::LayoutMetrics& /*oldLayoutMetrics*/) {}
  // After the update methods, with the parts that changed.
  virtual void finalizeUpdates(UpdateMask /*updateMask*/) {}

  // Draws the component's content, such as an image or text, as iOS's
  // component views do in drawRect: in the view's coordinates, above its
  // background and below its children and border. `paddingBox` is the view
  // inside its border, with its rounded corners. Call gtk_widget_queue_draw
  // on the view when the content changes.
  virtual void snapshotContent(
      GtkSnapshot* /*snapshot*/,
      const GskRoundedRect& /*paddingBox*/) {}

  // The props, once the view has some, as the component's own type.
  template <typename T>
  const T& propsAs() const {
    return static_cast<const T&>(*props_);
  }

  // The event emitter, as the component's own type, or null.
  template <typename T>
  const T* eventEmitterAs() const {
    return static_cast<const T*>(eventEmitter_.get());
  }

  RngtkView* const view_;
  facebook::react::Props::Shared props_;
  facebook::react::EventEmitter::Shared eventEmitter_;
  facebook::react::LayoutMetrics layoutMetrics_{
      facebook::react::EmptyLayoutMetrics};

 private:
  friend class GtkMountingManager;

  // Applies the parts in `mask` from `newShadowView`, as iOS's mounting
  // manager does: calls updateProps, updateState and updateLayoutMetrics for
  // those that changed, in that order, then finalizeUpdates. The mounting
  // manager calls it after applying what every view has.
  void update(
      const facebook::react::ShadowView& oldShadowView,
      const facebook::react::ShadowView& newShadowView,
      UpdateMask mask);
};

// What a component view also derives from to learn of each transaction that
// mounts in its surface, as iOS's RCTMountingTransactionObserving: when a
// change to its children must be applied whole, as a navigation view applies
// pushes and pops to its stack, or before the transaction removes them. Only
// for the few components that need it: it runs with every transaction.
class MountingTransactionObserving {
 public:
  virtual ~MountingTransactionObserving() = default;

  // Before the first mutation, unless the view is created in the
  // transaction.
  virtual void mountingTransactionWillMount(
      const facebook::react::MountingTransaction& /*transaction*/) {}
  // After the last mutation, unless the view is deleted in the transaction.
  virtual void mountingTransactionDidMount(
      const facebook::react::MountingTransaction& /*transaction*/) {}
};

} // namespace rngtk
