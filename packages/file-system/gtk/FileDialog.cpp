#include "FileDialog.h"

#include <gtk/gtk.h>
#include <rngtk/ActiveWindow.h>

#include <memory>
#include <utility>

namespace rngtk::file_system {

namespace {

using Done = std::function<void(FileDialogResult)>;

// The URI of each file a list model has.
std::vector<std::string> urisOf(GListModel* files) {
  std::vector<std::string> uris;
  const guint count = g_list_model_get_n_items(files);
  for (guint index = 0; index < count; index++) {
    auto* file = static_cast<GFile*>(g_list_model_get_item(files, index));
    gchar* uri = g_file_get_uri(file);
    uris.emplace_back(uri);
    g_free(uri);
    g_object_unref(file);
  }
  return uris;
}

// What the dialog answered with: the files chosen, or none if the user
// dismissed it, or why it failed.
FileDialogResult resultOf(GListModel* files, GFile* file, GError* error) {
  FileDialogResult result;
  if (files != nullptr) {
    result.uris = urisOf(files);
    g_object_unref(files);
  } else if (file != nullptr) {
    gchar* uri = g_file_get_uri(file);
    result.uris = std::vector<std::string>{uri};
    g_free(uri);
    g_object_unref(file);
  } else if (!g_error_matches(
                 error, GTK_DIALOG_ERROR, GTK_DIALOG_ERROR_DISMISSED)) {
    result.error = error->message;
  }
  if (error != nullptr) {
    g_error_free(error);
  }
  return result;
}

// Takes back what `showFileDialog` gave the dialog to call back with.
std::unique_ptr<Done> takeDone(gpointer data) {
  return std::unique_ptr<Done>(static_cast<Done*>(data));
}

void onOpened(GObject* source, GAsyncResult* result, gpointer data) {
  GError* error = nullptr;
  GFile* file =
      gtk_file_dialog_open_finish(GTK_FILE_DIALOG(source), result, &error);
  (*takeDone(data))(resultOf(nullptr, file, error));
}

void onOpenedMultiple(GObject* source, GAsyncResult* result, gpointer data) {
  GError* error = nullptr;
  GListModel* files = gtk_file_dialog_open_multiple_finish(
      GTK_FILE_DIALOG(source), result, &error);
  (*takeDone(data))(resultOf(files, nullptr, error));
}

void onSelectedFolder(GObject* source, GAsyncResult* result, gpointer data) {
  GError* error = nullptr;
  GFile* file = gtk_file_dialog_select_folder_finish(
      GTK_FILE_DIALOG(source), result, &error);
  (*takeDone(data))(resultOf(nullptr, file, error));
}

void onSelectedFolders(GObject* source, GAsyncResult* result, gpointer data) {
  GError* error = nullptr;
  GListModel* files = gtk_file_dialog_select_multiple_folders_finish(
      GTK_FILE_DIALOG(source), result, &error);
  (*takeDone(data))(resultOf(files, nullptr, error));
}

void onSaved(GObject* source, GAsyncResult* result, gpointer data) {
  GError* error = nullptr;
  GFile* file =
      gtk_file_dialog_save_finish(GTK_FILE_DIALOG(source), result, &error);
  (*takeDone(data))(resultOf(nullptr, file, error));
}

// The dialog's filters, as GTK takes them: a MIME type has a slash, which
// no file name's glob has.
GListModel* filtersOf(const FileDialog& dialog) {
  GListStore* store = g_list_store_new(GTK_TYPE_FILE_FILTER);
  for (const auto& [name, types] : dialog.filters) {
    GtkFileFilter* filter = gtk_file_filter_new();
    gtk_file_filter_set_name(filter, name.c_str());
    for (const auto& type : types) {
      if (type.find('/') != std::string::npos) {
        gtk_file_filter_add_mime_type(filter, type.c_str());
      } else {
        gtk_file_filter_add_pattern(filter, type.c_str());
      }
    }
    g_list_store_append(store, filter);
    g_object_unref(filter);
  }
  return G_LIST_MODEL(store);
}

} // namespace

void showFileDialog(
    const FileDialog& dialog,
    std::function<void(FileDialogResult)> done) {
  GtkFileDialog* fileDialog = gtk_file_dialog_new();
  if (dialog.title.has_value()) {
    gtk_file_dialog_set_title(fileDialog, dialog.title->c_str());
  }
  if (!dialog.filters.empty()) {
    GListModel* filters = filtersOf(dialog);
    gtk_file_dialog_set_filters(fileDialog, filters);
    g_object_unref(filters);
  }
  if (dialog.startIn.has_value()) {
    GFile* folder = g_file_new_for_uri(dialog.startIn->c_str());
    gtk_file_dialog_set_initial_folder(fileDialog, folder);
    g_object_unref(folder);
  }
  if (dialog.name.has_value()) {
    gtk_file_dialog_set_initial_name(fileDialog, dialog.name->c_str());
  }
  GtkWindow* parent = activeAppWindow();
  // The dialog holds itself while it shows, and calls back once.
  auto* data = new Done(std::move(done));
  switch (dialog.kind) {
    case FileDialog::Kind::OpenFiles:
      if (dialog.multiple) {
        gtk_file_dialog_open_multiple(
            fileDialog, parent, nullptr, onOpenedMultiple, data);
      } else {
        gtk_file_dialog_open(fileDialog, parent, nullptr, onOpened, data);
      }
      break;
    case FileDialog::Kind::OpenDirectories:
      if (dialog.multiple) {
        gtk_file_dialog_select_multiple_folders(
            fileDialog, parent, nullptr, onSelectedFolders, data);
      } else {
        gtk_file_dialog_select_folder(
            fileDialog, parent, nullptr, onSelectedFolder, data);
      }
      break;
    case FileDialog::Kind::Save:
      gtk_file_dialog_save(fileDialog, parent, nullptr, onSaved, data);
      break;
  }
  g_object_unref(fileDialog);
}

} // namespace rngtk::file_system
