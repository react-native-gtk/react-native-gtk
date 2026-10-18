#pragma once

#include <react/renderer/graphics/Size.h>

namespace facebook::react {

// Sets the size every Switch measures to: a GtkSwitch's, as iOS measures to
// a UISwitch's. The host measures one on the main thread, the only one GTK
// widgets can be measured on, before starting surfaces.
void setGtkSwitchSize(Size size);

} // namespace facebook::react
