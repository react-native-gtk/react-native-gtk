#include "ViewWidget.h"

#include <cmath>

namespace {

struct ViewState {
  facebook::react::Tag tag{};
  facebook::react::PointerEventsMode pointerEvents{};
  facebook::react::Rect frame;
  rngtk::ViewStyle style;
  PangoLayout* textLayout{nullptr};
  graphene_point_t textOrigin{};
  std::optional<graphene_rect_t> textClip;
  std::function<void(int, int)> onResize;
  int width{-1};
  int height{-1};
};

} // namespace

struct _RngtkView {
  GtkWidget parent_instance;
  // GObject does not run C++ constructors, so the C++ state is allocated in
  // init and freed in finalize.
  ViewState* state;
};

G_DEFINE_FINAL_TYPE(RngtkView, rngtk_view, GTK_TYPE_WIDGET)

namespace {

void rngtk_view_dispose(GObject* object) {
  while (GtkWidget* child = gtk_widget_get_first_child(GTK_WIDGET(object))) {
    gtk_widget_unparent(child);
  }
  G_OBJECT_CLASS(rngtk_view_parent_class)->dispose(object);
}

void rngtk_view_finalize(GObject* object) {
  auto* state = RNGTK_VIEW(object)->state;
  g_clear_object(&state->textLayout);
  delete state;
  G_OBJECT_CLASS(rngtk_view_parent_class)->finalize(object);
}

// Views have no size of their own: their parent allocates them the size
// React Native computed.
void rngtk_view_measure(
    GtkWidget* /*widget*/,
    GtkOrientation /*orientation*/,
    int /*forSize*/,
    int* minimum,
    int* natural,
    int* /*minimumBaseline*/,
    int* /*naturalBaseline*/) {
  *minimum = 0;
  *natural = 0;
}

void rngtk_view_size_allocate(
    GtkWidget* widget,
    int width,
    int height,
    int /*baseline*/) {
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (!RNGTK_IS_VIEW(child)) {
      continue;
    }
    const auto& frame = RNGTK_VIEW(child)->state->frame;
    // A transform keeps fractional positions, which an allocation rounds.
    graphene_point_t origin{
        static_cast<float>(frame.origin.x), static_cast<float>(frame.origin.y)};
    gtk_widget_allocate(
        child,
        static_cast<int>(std::ceil(frame.size.width)),
        static_cast<int>(std::ceil(frame.size.height)),
        -1,
        gsk_transform_translate(nullptr, &origin));
  }

  auto* state = RNGTK_VIEW(widget)->state;
  if (state->onResize && (width != state->width || height != state->height)) {
    state->width = width;
    state->height = height;
    state->onResize(width, height);
  }
}

void snapshotText(const ViewState& state, GtkSnapshot* snapshot) {
  if (state.textClip) {
    gtk_snapshot_push_clip(snapshot, &*state.textClip);
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &state.textOrigin);
  // Every run sets its own color; this is only a fallback.
  constexpr GdkRGBA kBlack{.red = 0, .green = 0, .blue = 0, .alpha = 1};
  gtk_snapshot_append_layout(snapshot, state.textLayout, &kBlack);
  gtk_snapshot_restore(snapshot);
  if (state.textClip) {
    gtk_snapshot_pop(snapshot);
  }
}

void rngtk_view_snapshot(GtkWidget* widget, GtkSnapshot* snapshot) {
  const auto& state = *RNGTK_VIEW(widget)->state;
  const auto& style = state.style;

  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds,
      0,
      0,
      static_cast<float>(gtk_widget_get_width(widget)),
      static_cast<float>(gtk_widget_get_height(widget)));
  GskRoundedRect outline;
  gsk_rounded_rect_init(
      &outline,
      &bounds,
      &style.cornerRadii[0],
      &style.cornerRadii[1],
      &style.cornerRadii[2],
      &style.cornerRadii[3]);
  // Scales down radii that do not fit, as CSS does.
  gsk_rounded_rect_normalize(&outline);
  const bool rounded = !gsk_rounded_rect_is_rectilinear(&outline);

  if (style.backgroundColor.alpha > 0) {
    if (rounded) {
      gtk_snapshot_push_rounded_clip(snapshot, &outline);
    }
    gtk_snapshot_append_color(snapshot, &style.backgroundColor, &bounds);
    if (rounded) {
      gtk_snapshot_pop(snapshot);
    }
  }

  if (state.textLayout != nullptr) {
    snapshotText(state, snapshot);
  }

  if (style.clipsChildren) {
    gtk_snapshot_push_rounded_clip(snapshot, &outline);
  }
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    gtk_widget_snapshot_child(widget, child, snapshot);
  }
  if (style.clipsChildren) {
    gtk_snapshot_pop(snapshot);
  }

  // Drawn over the children, as on iOS.
  for (float borderWidth : style.borderWidths) {
    if (borderWidth > 0) {
      gtk_snapshot_append_border(
          snapshot,
          &outline,
          style.borderWidths.data(),
          style.borderColors.data());
      break;
    }
  }
}

} // namespace

static void rngtk_view_class_init(RngtkViewClass* klass) {
  auto* objectClass = G_OBJECT_CLASS(klass);
  objectClass->dispose = rngtk_view_dispose;
  objectClass->finalize = rngtk_view_finalize;

  auto* widgetClass = GTK_WIDGET_CLASS(klass);
  widgetClass->measure = rngtk_view_measure;
  widgetClass->size_allocate = rngtk_view_size_allocate;
  widgetClass->snapshot = rngtk_view_snapshot;
}

static void rngtk_view_init(RngtkView* view) {
  view->state = new ViewState();
}

namespace rngtk {

GtkWidget* createViewWidget(facebook::react::Tag tag) {
  auto* view = RNGTK_VIEW(g_object_new(RNGTK_TYPE_VIEW, nullptr));
  view->state->tag = tag;
  return GTK_WIDGET(view);
}

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents) {
  view->state->pointerEvents = pointerEvents;
}

std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point) {
  using facebook::react::PointerEventsMode;

  const auto* state = view->state;
  if (state->pointerEvents == PointerEventsMode::None) {
    return std::nullopt;
  }
  GtkWidget* widget = GTK_WIDGET(view);
  const bool inside = point.x >= 0 && point.y >= 0 &&
      point.x < gtk_widget_get_width(widget) &&
      point.y < gtk_widget_get_height(widget);
  if (!inside && state->style.clipsChildren) {
    return std::nullopt;
  }

  if (state->pointerEvents != PointerEventsMode::BoxOnly) {
    // The last child is drawn on top.
    for (GtkWidget* child = gtk_widget_get_last_child(widget); child != nullptr;
         child = gtk_widget_get_prev_sibling(child)) {
      if (!RNGTK_IS_VIEW(child)) {
        continue;
      }
      const auto& origin = RNGTK_VIEW(child)->state->frame.origin;
      if (auto hit = hitTestView(RNGTK_VIEW(child), point - origin)) {
        return hit;
      }
    }
  }

  if (inside && state->pointerEvents != PointerEventsMode::BoxNone) {
    return HitTestResult{.tag = state->tag, .point = point};
  }
  return std::nullopt;
}

void setViewFrame(RngtkView* view, const facebook::react::Rect& frame) {
  auto* state = view->state;
  if (state->frame == frame) {
    return;
  }
  state->frame = frame;
  if (GtkWidget* parent = gtk_widget_get_parent(GTK_WIDGET(view))) {
    gtk_widget_queue_allocate(parent);
  }
}

void setViewStyle(RngtkView* view, const ViewStyle& style) {
  view->state->style = style;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewText(
    RngtkView* view,
    PangoLayout* layout,
    graphene_point_t origin,
    std::optional<graphene_rect_t> clip) {
  auto* state = view->state;
  g_clear_object(&state->textLayout);
  state->textLayout = layout;
  state->textOrigin = origin;
  state->textClip = clip;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewResizeCallback(
    RngtkView* view,
    std::function<void(int width, int height)> callback) {
  view->state->onResize = std::move(callback);
}

} // namespace rngtk
