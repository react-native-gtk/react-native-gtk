#include "app/AppWindow.h"

#include "app/ReducedMotion.h"

namespace rngtk {

AppWindow::AppWindow(
    GtkApplication* application,
    const std::string& title,
    WindowSize size,
    WindowSize minimumSize,
    std::shared_ptr<WindowState> windowState,
    const CreateWindow& createWindow)
    : overlay_(gtk_overlay_new()),
      size_(size),
      windowState_(std::move(windowState)) {
  window_ = GTK_WINDOW(g_object_ref(createWindow(application, overlay_)));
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
  g_signal_connect(
      gtk_settings_get_default(),
      "notify::gtk-xft-dpi",
      G_CALLBACK(onMetricsSourceChanged),
      this);
  g_signal_connect(
      gtk_settings_get_default(),
      "notify::gtk-interface-color-scheme",
      G_CALLBACK(onColorSchemeChanged),
      this);
  for (const char* signal :
       {"notify::gtk-enable-animations",
        "notify::gtk-interface-reduced-motion",
        "notify::gtk-interface-contrast"}) {
    g_signal_connect(
        gtk_settings_get_default(),
        signal,
        G_CALLBACK(onAccessibilityChanged),
        this);
  }
  g_signal_connect(
      gtk_settings_get_default(),
      "notify::gtk-overlay-scrolling",
      G_CALLBACK(onOverlayScrollingChanged),
      this);
  // Before JavaScript reads Dimensions, Appearance and AccessibilityInfo, as
  // the bundle loads, and lays out its first ScrollViews.
  windowState_->setMetrics(metrics());
  updateColorScheme();
  updateAccessibility();
  updateScrollbars();
}

AppWindow::~AppWindow() {
  g_signal_handlers_disconnect_by_data(gtk_settings_get_default(), this);
  g_signal_handlers_disconnect_by_data(window_, this);
  if (GdkSurface* surface = gtk_native_get_surface(GTK_NATIVE(window_))) {
    g_signal_handlers_disconnect_by_data(surface, this);
  }
  g_clear_object(&window_);
}

void AppWindow::setSurfaceView(GtkWidget* surfaceView) {
  surfaceView_ = surfaceView;
  gtk_overlay_set_child(GTK_OVERLAY(overlay_), surfaceView);
}

void AppWindow::addOverlay(GtkWidget* widget) {
  gtk_overlay_add_overlay(GTK_OVERLAY(overlay_), widget);
}

void AppWindow::updateMetrics() {
  windowState_->setMetrics(metrics());
}

void AppWindow::setEnding(bool ending) {
  ending_ = ending;
  updateActivity();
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
  // GTK scales text through its font resolution: 96 dots per inch, in 1024ths,
  // is no scaling. -1 is the default.
  int dpi = -1;
  g_object_get(gtk_settings_get_default(), "gtk-xft-dpi", &dpi, nullptr);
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
                             : gtk_widget_get_scale_factor(window)),
      .fontScale = dpi > 0 ? static_cast<float>(dpi) / (96 * 1024) : 1};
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
    windowState_->setActivity(Activity::Background);
  } else {
    windowState_->setActivity(
        gtk_window_is_active(window_) ? Activity::Active : Activity::Inactive);
  }
}

// The desktop's preference, or the app's choice (Appearance.setColorScheme).
void AppWindow::updateColorScheme() {
  GtkInterfaceColorScheme colorScheme = GTK_INTERFACE_COLOR_SCHEME_DEFAULT;
  g_object_get(
      gtk_settings_get_default(),
      "gtk-interface-color-scheme",
      &colorScheme,
      nullptr);
  windowState_->setColorScheme(
      colorScheme == GTK_INTERFACE_COLOR_SCHEME_DARK
          ? WindowState::ColorScheme::Dark
          : WindowState::ColorScheme::Light);
}

void AppWindow::updateAccessibility() {
  GtkInterfaceContrast contrast = GTK_INTERFACE_CONTRAST_NO_PREFERENCE;
  g_object_get(
      gtk_settings_get_default(), "gtk-interface-contrast", &contrast, nullptr);
  auto accessibility = windowState_->accessibility();
  accessibility.reduceMotion = prefersReducedMotion(gtk_settings_get_default());
  accessibility.highContrast = contrast == GTK_INTERFACE_CONTRAST_MORE;
  windowState_->setAccessibility(accessibility);
}

// As a new scrolled window measures them, unless they overlay its child: at
// their minimum size, which it gives them.
void AppWindow::updateScrollbars() {
  gboolean overlayScrolling = TRUE;
  g_object_get(
      gtk_settings_get_default(),
      "gtk-overlay-scrolling",
      &overlayScrolling,
      nullptr);
  if (overlayScrolling != FALSE) {
    windowState_->setScrollbars({});
    return;
  }
  g_autoptr(GtkWidget) scrolledWindow =
      GTK_WIDGET(g_object_ref_sink(gtk_scrolled_window_new()));
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      gtk_scrolled_window_get_vscrollbar(GTK_SCROLLED_WINDOW(scrolledWindow)),
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      &width,
      nullptr,
      nullptr,
      nullptr);
  gtk_widget_measure(
      gtk_scrolled_window_get_hscrollbar(GTK_SCROLLED_WINDOW(scrolledWindow)),
      GTK_ORIENTATION_VERTICAL,
      -1,
      &height,
      nullptr,
      nullptr,
      nullptr);
  windowState_->setScrollbars(
      {.width = static_cast<facebook::react::Float>(width),
       .height = static_cast<facebook::react::Float>(height)});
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

void AppWindow::onColorSchemeChanged(
    GObject* /*settings*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateColorScheme();
}

void AppWindow::onAccessibilityChanged(
    GObject* /*settings*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateAccessibility();
}

void AppWindow::onOverlayScrollingChanged(
    GObject* /*settings*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  static_cast<AppWindow*>(appWindow)->updateScrollbars();
}

void AppWindow::onPlacementChanged(
    GObject* /*window*/,
    GParamSpec* /*property*/,
    gpointer appWindow) {
  auto* self = static_cast<AppWindow*>(appWindow);
  self->windowState_->setPlacement({
      .maximized = gtk_window_is_maximized(self->window_) != FALSE,
      .fullscreen = gtk_window_is_fullscreen(self->window_) != FALSE,
  });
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
