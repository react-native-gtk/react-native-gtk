#include "mounting/ComponentViewRegistry.h"

#include "mounting/ViewWidget.h"

namespace rngtk {

using namespace facebook::react;

ComponentViewRegistry::~ComponentViewRegistry() {
  // Before the views they add to.
  for (auto& [tag, descriptor] : descriptors_) {
    descriptor.componentView.reset();
  }
  for (auto& [tag, descriptor] : descriptors_) {
    g_object_unref(descriptor.view);
  }
}

ComponentViewDescriptor& ComponentViewRegistry::add(
    Tag tag,
    SurfaceId surfaceId,
    GtkWidget* view,
    std::shared_ptr<ComponentView> componentView) {
  auto* rngtkView = RNGTK_VIEW(g_object_ref_sink(view));
  auto* transactionObserver =
      dynamic_cast<MountingTransactionObserving*>(componentView.get());
  if (componentView) {
    setViewComponentView(rngtkView, componentView.get());
  }
  if (transactionObserver != nullptr) {
    observers_[surfaceId].push_back(tag);
  }
  return descriptors_[tag] = ComponentViewDescriptor{
             .view = rngtkView,
             .surfaceId = surfaceId,
             .componentView = std::move(componentView),
             .transactionObserver = transactionObserver};
}

void ComponentViewRegistry::remove(Tag tag) {
  auto descriptor = descriptors_.find(tag);
  if (descriptor == descriptors_.end()) {
    return;
  }
  auto& [view, surfaceId, componentView, transactionObserver, shadowView] =
      descriptor->second;
  if (transactionObserver != nullptr) {
    if (auto observers = observers_.find(surfaceId);
        observers != observers_.end()) {
      std::erase(observers->second, tag);
      if (observers->second.empty()) {
        observers_.erase(observers);
      }
    }
  }
  if (componentView) {
    setViewComponentView(view, nullptr);
    componentView.reset();
  }
  g_object_unref(view);
  descriptors_.erase(descriptor);
}

ComponentViewDescriptor* ComponentViewRegistry::find(Tag tag) {
  auto descriptor = descriptors_.find(tag);
  return descriptor != descriptors_.end() ? &descriptor->second : nullptr;
}

const ComponentViewDescriptor* ComponentViewRegistry::find(Tag tag) const {
  auto descriptor = descriptors_.find(tag);
  return descriptor != descriptors_.end() ? &descriptor->second : nullptr;
}

std::vector<MountingTransactionObserving*>
ComponentViewRegistry::transactionObservers(SurfaceId surfaceId) const {
  std::vector<MountingTransactionObserving*> observers;
  if (auto tags = observers_.find(surfaceId); tags != observers_.end()) {
    for (Tag tag : tags->second) {
      observers.push_back(descriptors_.at(tag).transactionObserver);
    }
  }
  return observers;
}

} // namespace rngtk
