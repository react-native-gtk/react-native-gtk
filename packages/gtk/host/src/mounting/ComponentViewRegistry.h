#pragma once

#include "runtime/GObjectRef.h"

#include <gtk/gtk.h>
#include <react/renderer/core/ReactPrimitives.h>
#include <react/renderer/mounting/ShadowView.h>
#include <rngtk/ComponentView.h>

#include <memory>
#include <unordered_map>
#include <vector>

namespace rngtk {

// What the mounting manager keeps of a view, as iOS's
// RCTComponentViewDescriptor.
struct ComponentViewDescriptor {
  GObjectRef<RngtkView> view;
  facebook::react::SurfaceId surfaceId{0};
  // Its component view, or null for a plain view.
  std::shared_ptr<ComponentView> componentView;
  // Its component view, if that observes its surface's transactions.
  MountingTransactionObserving* transactionObserver{nullptr};
  // What it was last updated with: its props, which direct updates change,
  // and where its events go. Empty for a surface's root view.
  facebook::react::ShadowView shadowView;
};

// The views the mounting manager mounts, by tag, as iOS's
// RCTComponentViewRegistry: each one's widget, which it holds a reference
// to, and component view. A surface's root view has the surface's ID as its
// tag. Main thread only.
class ComponentViewRegistry {
 public:
  ComponentViewRegistry() = default;
  // Destroys the component views, then lets the widgets go.
  ~ComponentViewRegistry();

  ComponentViewRegistry(const ComponentViewRegistry&) = delete;
  ComponentViewRegistry& operator=(const ComponentViewRegistry&) = delete;

  // Adds `view`, a new widget, which it sinks, in the surface `surfaceId`,
  // with its component view, if any.
  ComponentViewDescriptor& add(
      facebook::react::Tag tag,
      facebook::react::SurfaceId surfaceId,
      GtkWidget* view,
      std::shared_ptr<ComponentView> componentView);

  // Destroys the view's component view, then lets its widget go.
  void remove(facebook::react::Tag tag);

  // Calls `visit` with every view.
  template <typename Visit>
  void forEach(Visit visit) {
    for (auto& [tag, descriptor] : descriptors_) {
      visit(descriptor);
    }
  }

  // The view `tag`, or null.
  ComponentViewDescriptor* find(facebook::react::Tag tag);
  const ComponentViewDescriptor* find(facebook::react::Tag tag) const;

  // The component views observing the transactions of `surfaceId`, in the
  // order they were created. A transaction an observer commits mounts after
  // the current one, so none is deleted while they are notified.
  std::vector<MountingTransactionObserving*> transactionObservers(
      facebook::react::SurfaceId surfaceId) const;

 private:
  std::unordered_map<facebook::react::Tag, ComponentViewDescriptor>
      descriptors_;
  // The views whose component views observe transactions, by surface, in the
  // order they were created.
  std::unordered_map<
      facebook::react::SurfaceId,
      std::vector<facebook::react::Tag>>
      observers_;
};

} // namespace rngtk
