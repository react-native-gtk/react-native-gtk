#include "mounting/ComponentView.h"

#include <glog/logging.h>

namespace rngtk {

void ComponentView::runCommand(
    const std::string& commandName,
    const folly::dynamic& /*args*/) {
  LOG(WARNING) << "Unsupported command " << commandName << " on view "
               << viewTag(view_);
}

void ComponentView::mountChild(RngtkView* child, int index) {
  insertViewChild(view_, GTK_WIDGET(child), index);
}

void ComponentView::unmountChild(RngtkView* child, int /*index*/) {
  removeViewChild(GTK_WIDGET(child));
}

} // namespace rngtk
