#include "mounting/SurfaceSettling.h"

#include "mounting/ViewWidgetPrivate.h"

#include <glog/logging.h>

#include <algorithm>
#include <iterator>
#include <optional>
#include <utility>
#include <vector>

namespace rngtk {

namespace {

// The views of a surface GTK gave a size React Native has not heard of, which
// wait for GTK to finish allocating the surface, the views GTK places, whose
// positions it reads then, as GTK moves a widget without allocating it again,
// and the views that hold a native child, whose natural size it measures
// then, as what the child holds changes it without allocating the view.
struct SurfaceSettling {
  // Each holds a reference.
  std::vector<GtkWidget*> views;
  // The mapped views GTK places. Each holds a reference.
  std::vector<GtkWidget*> placedViews;
  // The mapped views React Native lays out that hold a native child, which
  // GTK measures. Each holds a reference.
  std::vector<GtkWidget*> measuredViews;
  // What views reported, by the root of their React Native surface, which
  // each holds a reference to, to commit together.
  std::vector<std::pair<GtkWidget*, std::vector<SizedByGtkUpdate>>> reports;
  // While settleViews runs.
  bool isSettling{false};

  ~SurfaceSettling() {
    for (GtkWidget* view : views) {
      g_object_unref(view);
    }
    for (GtkWidget* view : placedViews) {
      g_object_unref(view);
    }
    for (GtkWidget* view : measuredViews) {
      g_object_unref(view);
    }
    for (auto& [root, updates] : reports) {
      g_object_unref(root);
    }
  }
};

constexpr const char* kSurfaceSettlingKey = "rngtk-surface-settling";

// Far more than views nest: sizes that have not settled by then never will.
constexpr int kMaxSettlingPasses = 64;

// Whether GTK's size for the view reaches React Native.
bool reportsItsSize(GtkWidget* widget) {
  const auto* state = stateOf(widget);
  return static_cast<bool>(state->onResize) ||
      static_cast<bool>(state->onSizedByGtk);
}

// Reports the size of a view GTK gave one, which may commit and mount.
void reportSize(GtkWidget* widget) {
  auto* state = stateOf(widget);
  state->isSettling = false;
  if (state->onResize) {
    state->onResize(state->width, state->height);
  } else if (state->onSizedByGtk) {
    state->onSizedByGtk(state->sizedByGtk);
  }
}

// What GTK places for the view: the widget a container holds in its place,
// if it has one, or the view.
GtkWidget* placedWidgetOf(GtkWidget* view) {
  GtkWidget* containerChild = stateOf(view)->containerChild;
  return containerChild != nullptr ? containerChild : view;
}

// Commits what views reported, each surface's in one commit.
void commitReports(SurfaceSettling& settling) {
  auto reports = std::exchange(settling.reports, {});
  for (auto& [root, updates] : reports) {
    if (const auto& commit = stateOf(root)->commitSizedByGtk) {
      commit(std::move(updates));
    }
    g_object_unref(root);
  }
}

// Where GTK placed what it places for a view (placedWidgetOf), from its
// border box: its top left corner, from its React parent's top left corner
// inside its border, as an absolutely positioned view's left and top are,
// and its size. The parent is where its component shows it: its view, or the
// widget a container holds in the view's place (containerChildOf). None while
// it has no parent, or no common ancestor with it.
std::optional<facebook::react::Rect> placedFrame(GtkWidget* view) {
  RngtkView* parent = stateOf(view)->reactParent;
  if (parent == nullptr) {
    return std::nullopt;
  }
  GtkWidget* shown = placedWidgetOf(GTK_WIDGET(parent));
  // Each from its border box: GTK's coordinates start inside a widget's
  // border and padding.
  graphene_rect_t bounds;
  graphene_rect_t shownBounds;
  if (!gtk_widget_compute_bounds(placedWidgetOf(view), shown, &bounds) ||
      !gtk_widget_compute_bounds(shown, shown, &shownBounds)) {
    return std::nullopt;
  }
  const auto& borderWidths = stateOf(parent)->style.borderWidths;
  return facebook::react::Rect{
      .origin =
          {.x = bounds.origin.x - shownBounds.origin.x - borderWidths[3],
           .y = bounds.origin.y - shownBounds.origin.y - borderWidths[0]},
      .size = {.width = bounds.size.width, .height = bounds.size.height}};
}

// The natural size of the native child of a view React Native lays out, for
// the view's width, inside the insets around the child.
facebook::react::Size nativeChildNaturalSize(GtkWidget* view, int width) {
  const auto* state = stateOf(view);
  const auto& insets = state->nativeChildInsets;
  return naturalSize(
      state->nativeChild,
      std::max(0, width - static_cast<int>(insets.left + insets.right)));
}

// Measures again the native child of a view React Native lays out, at the
// width GTK allocated the view, as what the child holds may have changed
// since without GTK allocating the view again. Returns whether that is new.
bool updateNaturalSize(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->sizedByGtk.natural || state->nativeChild == nullptr) {
    return false;
  }
  const auto natural = nativeChildNaturalSize(view, gtk_widget_get_width(view));
  if (natural == *state->sizedByGtk.natural) {
    return false;
  }
  state->sizedByGtk.natural = natural;
  return true;
}

// Reads where GTK placed a view it holds, which GTK may have moved without
// allocating it again, and, for the widget a container holds in a view's
// place, also its size, which no allocation of the view reports. Returns
// whether that is new.
bool updatePlacement(GtkWidget* view) {
  auto* state = stateOf(view);
  const auto frame = placedFrame(view);
  if (!frame) {
    return false;
  }
  auto allocation = state->sizedByGtk.allocated;
  if (state->containerChild != nullptr) {
    // GTK sizes the widget, as a native child.
    allocation = SizedByGtkState::Allocation{
        .position = frame->origin,
        .width = frame->size.width,
        .height = frame->size.height};
  } else if (allocation) {
    allocation->position = frame->origin;
  }
  if (allocation == state->sizedByGtk.allocated) {
    return false;
  }
  state->sizedByGtk.allocated = allocation;
  return true;
}

SurfaceSettling& settlingOf(GtkWidget* widget);

// Has the surface's settling read where GTK places what it places for the
// view, while that is mapped.
void startPlacing(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isPlacedByGtk) {
    state->isPlacedByGtk = true;
    settlingOf(placedWidgetOf(view))
        .placedViews.push_back(GTK_WIDGET(g_object_ref(view)));
  }
}

// Whether the view holds a native child GTK measures for React Native, which
// lays the view out.
bool isMeasuredByGtk(GtkWidget* view) {
  const auto* state = stateOf(view);
  return state->onSizedByGtk && state->nativeChild != nullptr &&
      !isInNativeWidget(view);
}

// Has the surface's settling measure the view's native child, while the view
// is mapped.
void startMeasuring(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isMeasuredByGtk) {
    state->isMeasuredByGtk = true;
    settlingOf(view).measuredViews.push_back(GTK_WIDGET(g_object_ref(view)));
  }
}

void stopMeasuring(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isMeasuredByGtk) {
    return;
  }
  state->isMeasuredByGtk = false;
  auto& measuredViews = settlingOf(view).measuredViews;
  const auto measured = std::ranges::find(measuredViews, view);
  if (measured != measuredViews.end()) {
    measuredViews.erase(measured);
    g_object_unref(view);
  }
}

void stopPlacing(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isPlacedByGtk) {
    return;
  }
  state->isPlacedByGtk = false;
  auto& placedViews = settlingOf(placedWidgetOf(view)).placedViews;
  const auto placed = std::ranges::find(placedViews, view);
  if (placed != placedViews.end()) {
    placedViews.erase(placed);
    g_object_unref(view);
  }
}

// Runs after GTK has allocated the surface, with no widget being allocated, so
// React Native can commit and mount, which adds, removes and queues widgets as
// any change does: GTK's allocation clears what is queued while it runs.
// Reports the new sizes and positions, in one commit for each React Native
// surface, then has their views place their children at the frames those
// sizes gave them, which gives views inside those their sizes, until none is
// new: however many views nest, GTK's layout phase, which runs only so many
// times a frame, has to run again once, and the frame paints only what
// settled.
void settleViews(
    GdkSurface* surface,
    int /*width*/,
    int /*height*/,
    gpointer data) {
  auto& settling = *static_cast<SurfaceSettling*>(data);
  settling.isSettling = true;
  auto& views = settling.views;
  for (int pass = 0;; ++pass) {
    for (GtkWidget* view : settling.placedViews) {
      auto* state = stateOf(view);
      if (!state->isSettling && updatePlacement(view)) {
        state->isSettling = true;
        views.push_back(GTK_WIDGET(g_object_ref(view)));
      }
    }
    // What the last pass committed may have changed what a native child
    // holds, as the rows of a list: React Native hears of the child's new
    // size in this layout, rather than once GTK allocates the view again.
    for (GtkWidget* view : settling.measuredViews) {
      auto* state = stateOf(view);
      if (!state->isSettling && updateNaturalSize(view)) {
        state->isSettling = true;
        views.push_back(GTK_WIDGET(g_object_ref(view)));
      }
    }
    if (views.empty()) {
      break;
    }
    if (pass == kMaxSettlingPasses) {
      LOG(ERROR)
          << "The sizes of GTK's widgets and React Native's views do not "
             "settle";
      gdk_surface_request_layout(surface);
      break;
    }
    const auto settled = std::exchange(views, {});
    for (GtkWidget* view : settled) {
      reportSize(view);
    }
    commitReports(settling);
    for (GtkWidget* view : settled) {
      // A commit may have removed it from the window.
      if (gtk_widget_get_root(view) != nullptr) {
        placeChildren(
            view, gtk_widget_get_width(view), gtk_widget_get_height(view));
      }
      g_object_unref(view);
    }
  }
  // What views reported without a new size, as when React Native replaced
  // their state.
  commitReports(settling);
  settling.isSettling = false;
}

// What holds the views of the surface `widget` is in, which runs settleViews
// from now on: the next layout, as what connects during a layout does not run
// in it.
SurfaceSettling& settlingOf(GtkWidget* widget) {
  GdkSurface* surface = gtk_native_get_surface(gtk_widget_get_native(widget));
  auto* settling = static_cast<SurfaceSettling*>(
      g_object_get_data(G_OBJECT(surface), kSurfaceSettlingKey));
  if (settling == nullptr) {
    settling = new SurfaceSettling();
    g_object_set_data_full(
        G_OBJECT(surface), kSurfaceSettlingKey, settling, [](gpointer data) {
          delete static_cast<SurfaceSettling*>(data);
        });
    // After GTK's own handler, which allocates the surface.
    g_signal_connect_after(
        surface, "layout", G_CALLBACK(settleViews), settling);
    gdk_surface_request_layout(surface);
  }
  return *settling;
}

// Keeps what GTK says of the view's size, and returns whether it is new.
bool updateSize(GtkWidget* widget, int width, int height) {
  auto* state = stateOf(widget);
  if (state->onResize) {
    const bool changed = width != state->width || height != state->height;
    state->width = width;
    state->height = height;
    return changed;
  }
  if (!state->onSizedByGtk) {
    return false;
  }
  SizedByGtkState size;
  if (isInNativeWidget(widget)) {
    // A native child is GTK's to size; what React Native lays out sizes the
    // view along the axes it is not filled on.
    const bool withNativeChild = state->nativeChild != nullptr;
    size.allocated = SizedByGtkState::Allocation{};
    // GTK has placed it, and its ancestors, before it allocates it.
    if (const auto frame = placedFrame(widget)) {
      size.allocated->position = frame->origin;
    }
    if (withNativeChild || isFilled(widget, GTK_ORIENTATION_HORIZONTAL)) {
      size.allocated->width = static_cast<facebook::react::Float>(width);
    }
    if (withNativeChild || isFilled(widget, GTK_ORIENTATION_VERTICAL)) {
      size.allocated->height = static_cast<facebook::react::Float>(height);
    }
  } else if (state->nativeChild != nullptr) {
    size.natural = nativeChildNaturalSize(widget, width);
  }
  const bool changed = size != state->sizedByGtk;
  state->sizedByGtk = size;
  return changed;
}

// The widget a container holds in a view's place, as GTK maps and unmaps it.
void onContainerChildMapped(GtkWidget* /*containerChild*/, gpointer view) {
  startPlacing(GTK_WIDGET(view));
}

void onContainerChildUnmapped(GtkWidget* /*containerChild*/, gpointer view) {
  stopPlacing(GTK_WIDGET(view));
}

} // namespace

void settleOnRealize(GtkWidget* view) {
  if (reportsItsSize(view)) {
    settlingOf(view);
  }
}

bool settleOnAllocate(GtkWidget* view, int width, int height) {
  auto* state = stateOf(view);
  if (updateSize(view, width, height) && !state->isSettling) {
    state->isSettling = true;
    settlingOf(view).views.push_back(GTK_WIDGET(g_object_ref(view)));
  }
  return state->isSettling;
}

void settleOnMap(GtkWidget* view) {
  if (isSizedByGtk(view)) {
    startPlacing(view);
  } else if (isMeasuredByGtk(view)) {
    startMeasuring(view);
  }
}

void settleOnUnmap(GtkWidget* view) {
  stopPlacing(view);
  stopMeasuring(view);
}

void settleOnNativeChildChange(GtkWidget* view) {
  if (!gtk_widget_get_mapped(view)) {
    return;
  }
  if (isMeasuredByGtk(view)) {
    startMeasuring(view);
  } else {
    stopMeasuring(view);
  }
}

void makeViewSurfaceRoot(
    RngtkView* view,
    std::function<void(int width, int height)> onResize) {
  stateOf(view)->isSurfaceRoot = true;
  stateOf(view)->onResize = std::move(onResize);
}

void setViewSizedByGtk(
    RngtkView* view,
    std::function<void(const SizedByGtkState& size)> onSize) {
  auto* state = stateOf(view);
  if (!onSize) {
    setViewSizedByGtkContainerChild(view, nullptr);
    stopMeasuring(GTK_WIDGET(view));
  }
  state->onSizedByGtk = std::move(onSize);
  // So the next allocation reports what GTK says.
  state->sizedByGtk = {};
  if (gtk_widget_get_mapped(GTK_WIDGET(view))) {
    if (isSizedByGtk(GTK_WIDGET(view))) {
      startPlacing(GTK_WIDGET(view));
    } else if (isMeasuredByGtk(GTK_WIDGET(view))) {
      startMeasuring(GTK_WIDGET(view));
    }
  }
  gtk_widget_queue_resize(GTK_WIDGET(view));
}

void setViewSizedByGtkContainerChild(RngtkView* view, GtkWidget* widget) {
  auto* state = stateOf(view);
  if (state->containerChild == widget) {
    return;
  }
  if (state->containerChild != nullptr) {
    stopPlacing(GTK_WIDGET(view));
    g_signal_handlers_disconnect_by_data(state->containerChild, view);
  }
  state->containerChild = widget;
  state->sizedByGtk = {};
  if (widget == nullptr) {
    return;
  }
  g_signal_connect(widget, "map", G_CALLBACK(onContainerChildMapped), view);
  g_signal_connect(widget, "unmap", G_CALLBACK(onContainerChildUnmapped), view);
  if (gtk_widget_get_mapped(widget)) {
    startPlacing(GTK_WIDGET(view));
  }
}

void setViewReactParent(RngtkView* view, RngtkView* parent) {
  stateOf(view)->reactParent = parent;
}

void setViewSizedByGtkCommit(RngtkView* root, SizedByGtkCommit commit) {
  stateOf(root)->commitSizedByGtk = std::move(commit);
}

void reportSizedByGtk(RngtkView* view, SizedByGtkUpdate update) {
  GtkWidget* placed = placedWidgetOf(GTK_WIDGET(view));
  GtkWidget* root = GTK_WIDGET(surfaceRootOf(placed));
  if (root == nullptr || gtk_widget_get_native(placed) == nullptr) {
    // Out of any window, GTK says nothing of it.
    return;
  }
  auto& settling = settlingOf(placed);
  auto reports = std::ranges::find(
      settling.reports, root, [](const auto& entry) { return entry.first; });
  if (reports == settling.reports.end()) {
    settling.reports.emplace_back(
        GTK_WIDGET(g_object_ref(root)), std::vector<SizedByGtkUpdate>{});
    reports = std::prev(settling.reports.end());
  }
  // Its latest only.
  auto& updates = reports->second;
  const auto previous =
      std::ranges::find(updates, update.family, &SizedByGtkUpdate::family);
  if (previous != updates.end()) {
    *previous = std::move(update);
  } else {
    updates.push_back(std::move(update));
  }
  // Committed as the surface settles: in this layout, if it is settling, or
  // in the next.
  if (!settling.isSettling) {
    gdk_surface_request_layout(
        gtk_native_get_surface(gtk_widget_get_native(placed)));
  }
}

} // namespace rngtk
