#include "app/AppWindow.h"

#include <adwaita.h>

namespace rngtk {

namespace {

// What a GtkWindow holds its AppWindow as.
GQuark appWindowQuark() {
  static const GQuark quark = g_quark_from_static_string("rngtk-app-window");
  return quark;
}

} // namespace

AppWindow::AppWindow(
    GtkApplication* application,
    facebook::react::SurfaceId surfaceId,
    const std::string& title,
    WindowSize size,
    WindowSize minimumSize,
    std::shared_ptr<Windows> windows)
    : surfaceId_(surfaceId),
      window_(
          GTK_WINDOW(g_object_ref(adw_application_window_new(application)))),
      titleBar_(adw_header_bar_new()),
      overlay_(gtk_overlay_new()),
      size_(size),
      windows_(std::move(windows)) {
  GtkWidget* toolbarView = adw_toolbar_view_new();
  adw_toolbar_view_add_top_bar(ADW_TOOLBAR_VIEW(toolbarView), titleBar_);
  adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(toolbarView), overlay_);
  adw_application_window_set_content(
      ADW_APPLICATION_WINDOW(window_), toolbarView);
  g_object_set_qdata(G_OBJECT(window_), appWindowQuark(), this);
  g_autoptr(GtkWindowGroup) group = gtk_window_group_new();
  gtk_window_group_add_window(group, window_);
  gtk_window_set_title(window_, title.c_str());
  gtk_window_set_default_size(window_, size.width, size.height);
  // As libadwaita's apps set it: the window's content does not, as React
  // Native's layout has no minimum size.
  gtk_widget_set_size_request(
      GTK_WIDGET(window_), minimumSize.width, minimumSize.height);
  g_signal_connect(window_, "realize", G_CALLBACK(onRealize), this);
  g_signal_connect(
      window_, "notify::is-active", G_CALLBACK(onActivitySourceChanged), this);
  g_signal_connect(
      window_, "notify::visible", G_CALLBACK(onActivitySourceChanged), this);
  for (const char* signal : {"notify::maximized", "notify::fullscreened"}) {
    g_signal_connect(window_, signal, G_CALLBACK(onPlacementChanged), this);
  }
  // Before JavaScript reads Dimensions, as the bundle loads.
  state_.metrics = metrics();
  windows_->add(surfaceId_, this, state_);
}

AppWindow::~AppWindow() {
  // While what shows over it can still move to another window.
  windows_->remove(surfaceId_);
  g_object_set_qdata(G_OBJECT(window_), appWindowQuark(), nullptr);
  g_signal_handlers_disconnect_by_data(window_, this);
  if (GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window_))) {
    g_signal_handlers_disconnect_by_data(surface, this);
  }
  // Hidden first, so what shows in it unmaps, as title bar requests pop,
  // while the window is whole.
  gtk_widget_set_visible(GTK_WIDGET(window_), FALSE);
  gtk_window_destroy(window_);
  g_clear_object(&window_);
}

void AppWindow::setSurfaceView(GtkWidget* surfaceView) {
  surfaceView_ = surfaceView;
  gtk_overlay_set_child(GTK_OVERLAY(overlay_), surfaceView);
}

void AppWindow::addOverlay(GtkWidget* widget) {
  gtk_overlay_add_overlay(GTK_OVERLAY(overlay_), widget);
}

void AppWindow::removeOverlay(GtkWidget* widget) {
  gtk_overlay_remove_overlay(GTK_OVERLAY(overlay_), widget);
}

void AppWindow::updateMetrics() {
  state_.metrics = metrics();
  windows_->update(surfaceId_, state_);
}

void AppWindow::setEnding(bool ending) {
  ending_ = ending;
  updateActivity();
}

void AppWindow::pushTitleBar(const TitleBarRequest* request) {
  titleBars_.push_back(request);
  titleBarChanged();
}

void AppWindow::popTitleBar(const TitleBarRequest* request) {
  std::erase(titleBars_, request);
  titleBarChanged();
}

// Hidden in full screen too, as GTK hides a window's own title bar.
void AppWindow::titleBarChanged() {
  const bool hidden = gtk_window_is_fullscreen(window_) ||
      (!titleBars_.empty() && titleBars_.back()->hidden());
  gtk_widget_set_visible(titleBar_, !hidden);
}

AppWindow* AppWindow::of(GtkWidget* widget) {
  GtkWidget* window = gtk_widget_get_ancestor(widget, GTK_TYPE_WINDOW);
  return window != nullptr ? static_cast<AppWindow*>(g_object_get_qdata(
                                 G_OBJECT(window), appWindowQuark()))
                           : nullptr;
}

// The window's metrics, as Dimensions and PixelRatio report them.
WindowState::Metrics AppWindow::metrics() const {
  using facebook::react::Float;
  GtkWidget* window = GTK_WIDGET(window_);
  GdkDisplay* display = gtk_widget_get_display(window);
  GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window));
  // The monitor the window is on, or the first one before it is shown.
  GdkMonitor* monitor = surface != nullptr
      ? gdk_display_get_monitor_at_surface(display, surface)
      : nullptr;
  GListModel* monitors = gdk_display_get_monitors(display);
  g_autoptr(GdkMonitor) first = nullptr;
  if (monitor == nullptr && g_list_model_get_n_items(monitors) > 0) {
    first = GDK_MONITOR(g_list_model_get_item(monitors, 0));
    monitor = first;
  }
  GdkRectangle screen{};
  if (monitor != nullptr) {
    gdk_monitor_get_geometry(monitor, &screen);
  }
  const int width =
      surfaceView_ != nullptr ? gtk_widget_get_width(surfaceView_) : 0;
  const int height =
      surfaceView_ != nullptr ? gtk_widget_get_height(surfaceView_) : 0;
  return WindowState::Metrics{
      // The size it opens at until the window is first allocated.
      .window =
          {.width = static_cast<Float>(width > 0 ? width : size_.width),
           .height = static_cast<Float>(height > 0 ? height : size_.height)},
      .screen =
          {.width = static_cast<Float>(screen.width),
           .height = static_cast<Float>(screen.height)},
      // React Native rounds layout to device pixels. Only the surface knows a
      // fractional scale; the widget's scale factor rounds it up.
      .scale = static_cast<float>(
          surface != nullptr ? gdk_surface_get_scale(surface)
                             : gtk_widget_get_scale_factor(window))};
}

// Active with the focus, inactive without it, and background while the
// compositor shows none of the window, once it is hidden, as it closes, or
// while the app may end.
void AppWindow::updateActivity() {
  using Activity = WindowState::Activity;
  GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window_));
  if (ending_ || !gtk_widget_get_visible(GTK_WIDGET(window_)) ||
      (surface != nullptr &&
       (gdk_toplevel_get_state(GDK_TOPLEVEL(surface)) &
        GDK_TOPLEVEL_STATE_SUSPENDED) != 0)) {
    state_.activity = Activity::Background;
  } else {
    state_.activity =
        gtk_window_is_active(window_) ? Activity::Active : Activity::Inactive;
  }
  windows_->update(surfaceId_, state_);
}

void AppWindow::onRealize(GtkWidget* window, gpointer appWindow) {
  GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window));
  // The scale and the screen change as the window moves between monitors.
  g_signal_connect(
      surface, "notify::scale", G_CALLBACK(onMetricsSourceChanged), appWindow);
  g_signal_connect(
      surface, "enter-monitor", G_CALLBACK(onMonitorEntered), appWindow);
  g_signal_connect(
      surface, "notify::state", G_CALLBACK(onActivitySourceChanged), appWindow);
}

void AppWindow::onMetricsSourceChanged(
    GObject* /*source*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateMetrics();
}

void AppWindow::onMonitorEntered(
    GdkSurface* /*surface*/,
    GdkMonitor* /*monitor*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateMetrics();
}

void AppWindow::onPlacementChanged(
    GObject* /*window*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  auto* self = static_cast<AppWindow*>(appWindow);
  self->state_.placement = {
      .maximized = gtk_window_is_maximized(self->window_) != FALSE,
      .fullscreen = gtk_window_is_fullscreen(self->window_) != FALSE,
  };
  self->windows_->update(self->surfaceId_, self->state_);
  self->titleBarChanged();
}

void AppWindow::onActivitySourceChanged(
    GObject* /*source*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateActivity();
}

GtkWindow* activeAppWindow() {
  auto* application = GTK_APPLICATION(g_application_get_default());
  return application != nullptr ? gtk_application_get_active_window(application)
                                : nullptr;
}

} // namespace rngtk
