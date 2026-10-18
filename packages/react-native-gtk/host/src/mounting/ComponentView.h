#pragma once

#include "mounting/ViewWidget.h"

#include <folly/dynamic.h>
#include <react/renderer/mounting/ShadowView.h>

#include <string>

namespace rngtk {

// Shows one instance of a component in GTK, as iOS's RCTComponentViewProtocol
// and Android's ViewManager do. Every instance has a view (RngtkView), which
// the mounting manager lays out and styles as any view; a component view adds
// the component's content to it: a GTK widget through setViewNativeChild, or
// drawing. Main thread only.
class ComponentView {
 public:
  explicit ComponentView(RngtkView* view) : view_(view) {}
  virtual ~ComponentView() = default;

  ComponentView(const ComponentView&) = delete;
  ComponentView& operator=(const ComponentView&) = delete;

  // Props, state, layout and event emitter, as each mount updates them,
  // after the mounting manager applies what every view has.
  virtual void update(const facebook::react::ShadowView& shadowView) {}

  // A command JavaScript dispatches to the view, such as TextInput's focus.
  virtual void runCommand(
      const std::string& commandName,
      const folly::dynamic& args);

  // Where the component's React children go. By default, in its view, at the
  // frames React Native computed. A container widget puts them in its own
  // slots instead.
  virtual void mountChild(RngtkView* child, int index);
  virtual void unmountChild(RngtkView* child, int index);

 protected:
  RngtkView* const view_;
};

} // namespace rngtk
