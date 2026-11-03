#include "devsupport/AccessibilityTree.h"

#include <gio/gio.h>
#include <unistd.h>

#include <algorithm>
#include <array>
#include <fstream>
#include <iostream>
#include <optional>
#include <sstream>
#include <string_view>
#include <utility>
#include <vector>

namespace rngtk {

namespace {

constexpr const char* kAccessibleInterface = "org.a11y.atspi.Accessible";
constexpr const char* kRootPath = "/org/a11y/atspi/accessible/root";
constexpr int kCallTimeoutMs = 5000;

// AT-SPI's states (AtspiStateType) that the tree shows, in its order, and
// the relations (AtspiRelationType).
constexpr std::array<std::pair<int, const char*>, 12> kStates{{
    {11, "focusable"},
    {12, "focused"},
    {4, "checked"},
    {32, "indeterminate"},
    {20, "pressed"},
    {23, "selected"},
    {10, "expanded"},
    {3, "busy"},
    {7, "editable"},
    {43, "read-only"},
    {17, "multi-line"},
    {16, "modal"},
}};
constexpr int kStateSensitive = 24;
constexpr std::array<std::pair<guint32, const char*>, 3> kRelations{{
    {2, "labelled-by"},
    {1, "label-for"},
    {18, "described-by"},
}};

// `value` in quotes, with its quotes, backslashes and newlines escaped.
std::string quoted(const std::string& value) {
  std::string result = "\"";
  for (const char c : value) {
    if (c == '\n') {
      result += "\\n";
    } else {
      if (c == '"' || c == '\\') {
        result += '\\';
      }
      result += c;
    }
  }
  return result + '"';
}

struct Object {
  std::string busName;
  std::string path;
};

class Reader {
 public:
  explicit Reader(GDBusConnection* connection) : connection_(connection) {}

  // Calls `method` of `interface` on `object`, or returns null.
  GVariant* call(
      const Object& object,
      const char* interface,
      const char* method,
      GVariant* parameters,
      const char* replyType) const {
    return g_dbus_connection_call_sync(
        connection_,
        object.busName.c_str(),
        object.path.c_str(),
        interface,
        method,
        parameters,
        G_VARIANT_TYPE(replyType),
        G_DBUS_CALL_FLAGS_NONE,
        kCallTimeoutMs,
        nullptr,
        nullptr);
  }

  // The value of a property, or null.
  GVariant* property(
      const Object& object,
      const char* interface,
      const char* name) const {
    GVariant* reply = call(
        object,
        "org.freedesktop.DBus.Properties",
        "Get",
        g_variant_new("(ss)", interface, name),
        "(v)");
    if (reply == nullptr) {
      return nullptr;
    }
    GVariant* value = nullptr;
    g_variant_get(reply, "(v)", &value);
    g_variant_unref(reply);
    return value;
  }

  std::string stringProperty(
      const Object& object,
      const char* interface,
      const char* name) const {
    GVariant* value = property(object, interface, name);
    if (value == nullptr) {
      return {};
    }
    std::string result = g_variant_get_string(value, nullptr);
    g_variant_unref(value);
    return result;
  }

  std::string stringReply(
      const Object& object,
      const char* interface,
      const char* method,
      GVariant* parameters = nullptr) const {
    GVariant* reply = call(object, interface, method, parameters, "(s)");
    if (reply == nullptr) {
      return {};
    }
    const char* value = nullptr;
    g_variant_get(reply, "(&s)", &value);
    std::string result = value;
    g_variant_unref(reply);
    return result;
  }

  std::vector<Object> children(const Object& object) const {
    std::vector<Object> result;
    GVariant* reply =
        call(object, kAccessibleInterface, "GetChildren", nullptr, "(a(so))");
    if (reply == nullptr) {
      return result;
    }
    GVariantIter* iter = nullptr;
    g_variant_get(reply, "(a(so))", &iter);
    const char* busName = nullptr;
    const char* path = nullptr;
    while (g_variant_iter_loop(iter, "(&s&o)", &busName, &path)) {
      result.push_back({busName, path});
    }
    g_variant_iter_free(iter);
    g_variant_unref(reply);
    return result;
  }

  void write(const Object& object, int depth, std::ostream& out) const {
    out << std::string(static_cast<size_t>(depth) * 2, ' ')
        << stringReply(object, kAccessibleInterface, "GetRoleName");
    writeQuoted("", stringProperty(object, kAccessibleInterface, "Name"), out);
    writeQuoted(
        "description=",
        stringProperty(object, kAccessibleInterface, "Description"),
        out);
    writeStates(object, out);
    writeQuoted("placeholder=", attribute(object, "placeholder-text"), out);

    std::vector<std::string> interfaces;
    if (GVariant* reply = call(
            object, kAccessibleInterface, "GetInterfaces", nullptr, "(as)")) {
      GVariantIter* iter = nullptr;
      g_variant_get(reply, "(as)", &iter);
      const char* name = nullptr;
      while (g_variant_iter_loop(iter, "&s", &name)) {
        interfaces.emplace_back(name);
      }
      g_variant_iter_free(iter);
      g_variant_unref(reply);
    }
    const auto has = [&interfaces](const char* name) {
      return std::ranges::find(interfaces, name) != interfaces.end();
    };
    if (has("org.a11y.atspi.Text")) {
      writeText(object, out);
    }
    if (has("org.a11y.atspi.Value")) {
      writeValue(object, out);
    }
    if (has("org.a11y.atspi.Action")) {
      writeActions(object, out);
    }
    writeRelations(object, out);
    out << '\n';

    for (const auto& child : children(object)) {
      write(child, depth + 1, out);
    }
  }

 private:
  static void
  writeQuoted(const char* label, const std::string& value, std::ostream& out) {
    if (!value.empty()) {
      out << ' ' << label << quoted(value);
    }
  }

  // One of the object's attributes, or empty.
  std::string attribute(const Object& object, const char* name) const {
    GVariant* reply =
        call(object, kAccessibleInterface, "GetAttributes", nullptr, "(a{ss})");
    if (reply == nullptr) {
      return {};
    }
    GVariant* attributes = g_variant_get_child_value(reply, 0);
    const char* value = nullptr;
    std::string result;
    if (g_variant_lookup(attributes, name, "&s", &value)) {
      result = value;
    }
    g_variant_unref(attributes);
    g_variant_unref(reply);
    return result;
  }

  void writeStates(const Object& object, std::ostream& out) const {
    GVariant* reply =
        call(object, kAccessibleInterface, "GetState", nullptr, "(au)");
    if (reply == nullptr) {
      return;
    }
    std::array<guint32, 2> bits{};
    GVariantIter* iter = nullptr;
    g_variant_get(reply, "(au)", &iter);
    guint32 word = 0;
    size_t index = 0;
    while (g_variant_iter_loop(iter, "u", &word)) {
      if (index < bits.size()) {
        bits.at(index++) = word;
      }
    }
    g_variant_iter_free(iter);
    g_variant_unref(reply);
    const auto isSet = [&bits](int state) {
      return (bits.at(static_cast<size_t>(state / 32)) &
              (1U << (state % 32))) != 0;
    };

    std::vector<const char*> names;
    if (!isSet(kStateSensitive)) {
      names.push_back("insensitive");
    }
    for (const auto& [state, name] : kStates) {
      if (isSet(state)) {
        names.push_back(name);
      }
    }
    if (names.empty()) {
      return;
    }
    out << " [";
    for (size_t i = 0; i < names.size(); ++i) {
      out << (i > 0 ? ", " : "") << names[i];
    }
    out << ']';
  }

  // The text, unless it is the object's name, as a label's is, with what is
  // selected, or the word the caret is at once it has moved.
  void writeText(const Object& object, std::ostream& out) const {
    constexpr const char* kText = "org.a11y.atspi.Text";
    const auto text =
        stringReply(object, kText, "GetText", g_variant_new("(ii)", 0, -1));
    if (text != stringProperty(object, kAccessibleInterface, "Name")) {
      writeQuoted("text=", text, out);
    }
    if (GVariant* reply = call(
            object, kText, "GetSelection", g_variant_new("(i)", 0), "(ii)")) {
      int start = 0;
      int end = 0;
      g_variant_get(reply, "(ii)", &start, &end);
      g_variant_unref(reply);
      if (end > start) {
        writeQuoted(
            "selected=",
            stringReply(
                object, kText, "GetText", g_variant_new("(ii)", start, end)),
            out);
      }
    }
    GVariant* caret = property(object, kText, "CaretOffset");
    if (caret == nullptr) {
      return;
    }
    const int offset = g_variant_get_int32(caret);
    g_variant_unref(caret);
    // AT-SPI's granularities: char, word, sentence, line, paragraph.
    constexpr guint32 kGranularityWord = 1;
    if (offset <= 0) {
      return;
    }
    if (GVariant* reply = call(
            object,
            kText,
            "GetStringAtOffset",
            g_variant_new("(iu)", offset, kGranularityWord),
            "(sii)")) {
      const char* word = nullptr;
      g_variant_get(reply, "(&sii)", &word, nullptr, nullptr);
      writeQuoted("word-at-caret=", word, out);
      g_variant_unref(reply);
    }
  }

  void writeValue(const Object& object, std::ostream& out) const {
    const auto number = [this, &object](const char* name) {
      GVariant* value = property(object, "org.a11y.atspi.Value", name);
      if (value == nullptr) {
        return 0.0;
      }
      const double result = g_variant_get_double(value);
      g_variant_unref(value);
      return result;
    };
    out << " value=" << number("CurrentValue") << " [" << number("MinimumValue")
        << ", " << number("MaximumValue") << ']';
    writeQuoted(
        "value-text=",
        stringProperty(object, "org.a11y.atspi.Value", "Text"),
        out);
  }

  void writeActions(const Object& object, std::ostream& out) const {
    GVariant* reply = call(
        object, "org.a11y.atspi.Action", "GetActions", nullptr, "(a(sss))");
    if (reply == nullptr) {
      return;
    }
    std::vector<std::string> names;
    GVariantIter* iter = nullptr;
    g_variant_get(reply, "(a(sss))", &iter);
    const char* name = nullptr;
    while (g_variant_iter_loop(iter, "(&sss)", &name, nullptr, nullptr)) {
      // Whether a password's text offers it follows what the display's
      // clipboard holds, not the app.
      if (std::string_view(name) != "clipboard.paste") {
        names.emplace_back(name);
      }
    }
    g_variant_iter_free(iter);
    g_variant_unref(reply);
    if (names.empty()) {
      return;
    }
    out << " actions=";
    for (size_t i = 0; i < names.size(); ++i) {
      out << (i > 0 ? "," : "") << names[i];
    }
  }

  void writeRelations(const Object& object, std::ostream& out) const {
    GVariant* reply = call(
        object, kAccessibleInterface, "GetRelationSet", nullptr, "(a(ua(so)))");
    if (reply == nullptr) {
      return;
    }
    GVariantIter* relations = nullptr;
    g_variant_get(reply, "(a(ua(so)))", &relations);
    guint32 type = 0;
    GVariantIter* targets = nullptr;
    while (g_variant_iter_loop(relations, "(ua(so))", &type, &targets)) {
      const auto relation = std::ranges::find(
          kRelations, type, &std::pair<guint32, const char*>::first);
      if (relation == kRelations.end()) {
        continue;
      }
      const char* busName = nullptr;
      const char* path = nullptr;
      while (g_variant_iter_loop(targets, "(&s&o)", &busName, &path)) {
        const std::string label = std::string(relation->second) + "=";
        writeQuoted(
            label.c_str(),
            stringProperty({busName, path}, kAccessibleInterface, "Name"),
            out);
      }
    }
    g_variant_iter_free(relations);
    g_variant_unref(reply);
  }

  GDBusConnection* connection_;
};

// The accessibility bus, which GTK connects to: AT_SPI_BUS_ADDRESS, or the
// one the session bus knows.
GDBusConnection* connectToAccessibilityBus(GError** error) {
  std::string address;
  if (const char* fromEnvironment = g_getenv("AT_SPI_BUS_ADDRESS")) {
    address = fromEnvironment;
  } else {
    GDBusConnection* session =
        g_bus_get_sync(G_BUS_TYPE_SESSION, nullptr, error);
    if (session == nullptr) {
      return nullptr;
    }
    GVariant* reply = g_dbus_connection_call_sync(
        session,
        "org.a11y.Bus",
        "/org/a11y/bus",
        "org.a11y.Bus",
        "GetAddress",
        nullptr,
        G_VARIANT_TYPE("(s)"),
        G_DBUS_CALL_FLAGS_NONE,
        kCallTimeoutMs,
        nullptr,
        error);
    g_object_unref(session);
    if (reply == nullptr) {
      return nullptr;
    }
    const char* value = nullptr;
    g_variant_get(reply, "(&s)", &value);
    address = value;
    g_variant_unref(reply);
  }
  return g_dbus_connection_new_for_address_sync(
      address.c_str(),
      static_cast<GDBusConnectionFlags>(
          G_DBUS_CONNECTION_FLAGS_AUTHENTICATION_CLIENT |
          G_DBUS_CONNECTION_FLAGS_MESSAGE_BUS_CONNECTION),
      nullptr,
      nullptr,
      error);
}

// Whether the connection `name` is GTK's in this app, by the name it gives its
// root: the bus's process IDs aren't this sandbox's.
bool hasThisProgramsRoot(GDBusConnection* connection, const char* name) {
  GVariant* reply = g_dbus_connection_call_sync(
      connection,
      name,
      kRootPath,
      "org.freedesktop.DBus.Properties",
      "Get",
      g_variant_new("(ss)", kAccessibleInterface, "Name"),
      G_VARIANT_TYPE("(v)"),
      G_DBUS_CALL_FLAGS_NONE,
      kCallTimeoutMs,
      nullptr,
      nullptr);
  if (reply == nullptr) {
    return false;
  }
  GVariant* value = nullptr;
  g_variant_get(reply, "(v)", &value);
  const bool matches = g_variant_is_of_type(value, G_VARIANT_TYPE_STRING) &&
      g_strcmp0(g_variant_get_string(value, nullptr), g_get_prgname()) == 0;
  g_variant_unref(value);
  g_variant_unref(reply);
  return matches;
}

// GTK's connection to the bus: the other one this process has.
std::optional<std::string> findApplication(GDBusConnection* connection) {
  const bool sandboxed = g_file_test("/.flatpak-info", G_FILE_TEST_EXISTS);
  GVariant* names = g_dbus_connection_call_sync(
      connection,
      "org.freedesktop.DBus",
      "/org/freedesktop/DBus",
      "org.freedesktop.DBus",
      "ListNames",
      nullptr,
      G_VARIANT_TYPE("(as)"),
      G_DBUS_CALL_FLAGS_NONE,
      kCallTimeoutMs,
      nullptr,
      nullptr);
  if (names == nullptr) {
    return std::nullopt;
  }
  std::optional<std::string> result;
  const std::string ownName = g_dbus_connection_get_unique_name(connection);
  GVariantIter* iter = nullptr;
  g_variant_get(names, "(as)", &iter);
  const char* name = nullptr;
  while (g_variant_iter_loop(iter, "&s", &name)) {
    if (name[0] != ':' || name == ownName) {
      continue;
    }
    if (sandboxed) {
      if (hasThisProgramsRoot(connection, name)) {
        result = name;
      }
      continue;
    }
    GVariant* pid = g_dbus_connection_call_sync(
        connection,
        "org.freedesktop.DBus",
        "/org/freedesktop/DBus",
        "org.freedesktop.DBus",
        "GetConnectionUnixProcessID",
        g_variant_new("(s)", name),
        G_VARIANT_TYPE("(u)"),
        G_DBUS_CALL_FLAGS_NONE,
        kCallTimeoutMs,
        nullptr,
        nullptr);
    if (pid == nullptr) {
      continue;
    }
    guint32 value = 0;
    g_variant_get(pid, "(u)", &value);
    g_variant_unref(pid);
    if (value == static_cast<guint32>(getpid())) {
      result = name;
    }
  }
  g_variant_iter_free(iter);
  g_variant_unref(names);
  return result;
}

struct SaveData {
  GDBusConnection* connection;
  std::string path;
  std::vector<std::string> announcements;
  std::string pointerCursor;
};

void writeTree(
    GTask* task,
    gpointer /*source*/,
    gpointer data,
    GCancellable* /*cancellable*/) {
  const auto* save = static_cast<const SaveData*>(data);
  std::ostringstream out;
  if (auto application = findApplication(save->connection)) {
    Reader(save->connection).write({*application, kRootPath}, 0, out);
  } else {
    std::cerr << "RNGTK_ACCESSIBILITY_TREE: the app is not on the "
              << "accessibility bus\n";
  }
  if (!save->pointerCursor.empty()) {
    out << "\npointer cursor: " << save->pointerCursor << '\n';
  }
  if (!save->announcements.empty()) {
    out << "\nannouncements:\n";
    for (const auto& announcement : save->announcements) {
      out << "  " << announcement << '\n';
    }
  }
  std::ofstream(save->path) << out.str();
  g_task_return_boolean(task, TRUE);
}

} // namespace

AccessibilityTree::AccessibilityTree() {
  GError* error = nullptr;
  connection_ = connectToAccessibilityBus(&error);
  if (connection_ == nullptr) {
    std::cerr << "RNGTK_ACCESSIBILITY_TREE: no accessibility bus: "
              << error->message << '\n';
    g_error_free(error);
    return;
  }
  subscription_ = g_dbus_connection_signal_subscribe(
      connection_,
      nullptr,
      "org.a11y.atspi.Event.Object",
      "Announcement",
      nullptr,
      nullptr,
      G_DBUS_SIGNAL_FLAGS_NONE,
      onAnnouncement,
      this,
      nullptr);
}

AccessibilityTree::~AccessibilityTree() {
  if (connection_ != nullptr) {
    g_dbus_connection_signal_unsubscribe(connection_, subscription_);
    g_object_unref(connection_);
  }
}

void AccessibilityTree::onAnnouncement(
    GDBusConnection* /*connection*/,
    const char* /*sender*/,
    const char* /*path*/,
    const char* /*interface*/,
    const char* /*signal*/,
    GVariant* parameters,
    gpointer self) {
  // (detail, politeness, unused, message, properties), with AT-SPI's
  // politeness: 1 is polite, 2 assertive.
  gint32 politeness = 0;
  GVariant* message = nullptr;
  g_variant_get(
      parameters,
      "(&siiv@a{sv})",
      nullptr,
      &politeness,
      nullptr,
      &message,
      nullptr);
  if (g_variant_is_of_type(message, G_VARIANT_TYPE_STRING)) {
    static_cast<AccessibilityTree*>(self)->announcements_.push_back(
        std::string(politeness == 2 ? "assertive " : "polite ") +
        quoted(g_variant_get_string(message, nullptr)));
  }
  g_variant_unref(message);
}

void AccessibilityTree::save(
    std::string path,
    std::string pointerCursor,
    std::function<void()> done) {
  if (connection_ == nullptr) {
    done();
    return;
  }
  using Done = std::function<void()>;
  GTask* task = g_task_new(
      nullptr,
      nullptr,
      [](GObject* /*source*/, GAsyncResult* /*result*/, gpointer data) {
        auto* done = static_cast<Done*>(data);
        (*done)();
        delete done;
      },
      new Done(std::move(done)));
  g_task_set_task_data(
      task,
      new SaveData{
          .connection = G_DBUS_CONNECTION(g_object_ref(connection_)),
          .path = std::move(path),
          .announcements = announcements_,
          .pointerCursor = std::move(pointerCursor)},
      [](gpointer data) {
        auto* save = static_cast<SaveData*>(data);
        g_object_unref(save->connection);
        delete save;
      });
  g_task_run_in_thread(task, writeTree);
  g_object_unref(task);
}

} // namespace rngtk
