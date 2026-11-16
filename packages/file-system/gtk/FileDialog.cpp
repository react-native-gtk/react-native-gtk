#include "FileDialog.h"

#include <gtk/gtk.h>
#include <rngtk/ActiveWindow.h>

#include <memory>
#include <utility>

namespace rngtk::file_system {

namespace {

// What a dialog showing calls back with, once: what it asks for, and what
// to tell.
struct Showing {
  FileDialog::Kind kind;
  bool multiple;
  std::function<void(FileDialogResult)> done;
};

// The URI of each file the dialog answered with.
std::vector<std::string> urisOf(GListModel* files) {
  std::vector<std::string> uris;
  const guint count = g_list_model_get_n_items(files);
  for (guint index = 0; index < count; index++) {
    g_autoptr(GFile) file =
        static_cast<GFile*>(g_list_model_get_item(files, index));
    g_autofree gchar* uri = g_file_get_uri(file);
    uris.emplace_back(uri);
  }
  return uris;
}

// Finishes the dialog as what it asked for: the files chosen, as a list,
// as GTK gives several, or null if the user dismissed it.
GListModel* finish(
    const Showing& showing,
    GtkFileDialog* dialog,
    GAsyncResult* result,
    GError** error) {
  GFile* file = nullptr;
  switch (showing.kind) {
    case FileDialog::Kind::OpenFiles:
      if (showing.multiple) {
        return gtk_file_dialog_open_multiple_finish(dialog, result, error);
      }
      file = gtk_file_dialog_open_finish(dialog, result, error);
      break;
    case FileDialog::Kind::OpenDirectories:
      if (showing.multiple) {
        return gtk_file_dialog_select_multiple_folders_finish(
            dialog, result, error);
      }
      file = gtk_file_dialog_select_folder_finish(dialog, result, error);
      break;
    case FileDialog::Kind::Save:
      file = gtk_file_dialog_save_finish(dialog, result, error);
      break;
  }
  if (file == nullptr) {
    return nullptr;
  }
  GListStore* files = g_list_store_new(G_TYPE_FILE);
  g_list_store_append(files, file);
  g_object_unref(file);
  return G_LIST_MODEL(files);
}

void onAnswered(GObject* source, GAsyncResult* result, gpointer data) {
  std::unique_ptr<Showing> showing(static_cast<Showing*>(data));
  g_autoptr(GError) error = nullptr;
  g_autoptr(GListModel) files =
      finish(*showing, GTK_FILE_DIALOG(source), result, &error);
  FileDialogResult answer;
  if (files != nullptr) {
    answer.uris = urisOf(files);
  } else if (!g_error_matches(
                 error, GTK_DIALOG_ERROR, GTK_DIALOG_ERROR_DISMISSED)) {
    answer.error = error->message;
  }
  showing->done(std::move(answer));
}

// The dialog's filters, as GTK takes them: a MIME type has a slash, which
// no file name's glob has.
GListModel* filtersOf(const FileDialog& dialog) {
  GListStore* store = g_list_store_new(GTK_TYPE_FILE_FILTER);
  for (const auto& [name, types] : dialog.filters) {
    g_autoptr(GtkFileFilter) filter = gtk_file_filter_new();
    gtk_file_filter_set_name(filter, name.c_str());
    for (const auto& type : types) {
      if (type.find('/') != std::string::npos) {
        gtk_file_filter_add_mime_type(filter, type.c_str());
      } else {
        gtk_file_filter_add_pattern(filter, type.c_str());
      }
    }
    g_list_store_append(store, filter);
  }
  return G_LIST_MODEL(store);
}

} // namespace

void showFileDialog(
    const FileDialog& dialog,
    std::function<void(FileDialogResult)> done) {
  g_autoptr(GtkFileDialog) fileDialog = gtk_file_dialog_new();
  if (dialog.title.has_value()) {
    gtk_file_dialog_set_title(fileDialog, dialog.title->c_str());
  }
  if (!dialog.filters.empty()) {
    g_autoptr(GListModel) filters = filtersOf(dialog);
    gtk_file_dialog_set_filters(fileDialog, filters);
  }
  if (dialog.startIn.has_value()) {
    g_autoptr(GFile) folder = g_file_new_for_uri(dialog.startIn->c_str());
    gtk_file_dialog_set_initial_folder(fileDialog, folder);
  }
  if (dialog.name.has_value()) {
    gtk_file_dialog_set_initial_name(fileDialog, dialog.name->c_str());
  }
  GtkWindow* parent = activeAppWindow();
  // The dialog holds itself while it shows, and calls back once.
  auto* showing = new Showing{dialog.kind, dialog.multiple, std::move(done)};
  switch (dialog.kind) {
    case FileDialog::Kind::OpenFiles:
      (dialog.multiple ? gtk_file_dialog_open_multiple : gtk_file_dialog_open)(
          fileDialog, parent, nullptr, onAnswered, showing);
      break;
    case FileDialog::Kind::OpenDirectories:
      (dialog.multiple ? gtk_file_dialog_select_multiple_folders
                       : gtk_file_dialog_select_folder)(
          fileDialog, parent, nullptr, onAnswered, showing);
      break;
    case FileDialog::Kind::Save:
      gtk_file_dialog_save(fileDialog, parent, nullptr, onAnswered, showing);
      break;
  }
}

} // namespace rngtk::file_system
