#include <gtk/gtk.h>

namespace {

void onActivate(GtkApplication* app, gpointer /*userData*/) {
  GtkWidget* window = gtk_application_window_new(app);
  gtk_window_set_title(GTK_WINDOW(window), "React Native GTK");
  gtk_window_set_default_size(GTK_WINDOW(window), 800, 600);
  gtk_window_set_child(
      GTK_WINDOW(window),
      gtk_label_new("React Native is not wired up yet."));
  gtk_window_present(GTK_WINDOW(window));
}

} // namespace

int main(int argc, char** argv) {
  // The application ID will come from the app's configuration once the host
  // runs React Native.
  GtkApplication* app = gtk_application_new(nullptr, G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(app, "activate", G_CALLBACK(onActivate), nullptr);
  int status = g_application_run(G_APPLICATION(app), argc, argv);
  g_object_unref(app);
  return status;
}
