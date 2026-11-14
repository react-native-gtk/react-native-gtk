/*
 * The driver's accessibility reader: reads the apps on an accessibility bus
 * as assistive technologies such as Orca read them, over AT-SPI, from a
 * process of its own. It runs with the bus's address, records what the apps
 * announce from then on, and answers each line on its standard input with
 * "ok", or "error" and why:
 *
 *   tree <pid> <file>  saves to that file the tree of the app process <pid>
 *                      has on the bus: one line for each object, indented
 *                      below its parent, with its role, name, description,
 *                      states, placeholder, text, value, actions and labels,
 *                      then what the app announced, if anything
 */

#include <gio/gio.h>
#include <gio/gunixinputstream.h>
#include <stdio.h>
#include <string.h>

#define ACCESSIBLE "org.a11y.atspi.Accessible"
#define ROOT_PATH "/org/a11y/atspi/accessible/root"

static const int call_timeout_ms = 5000;

/* AT-SPI's states (AtspiStateType) that the tree shows, in AT-SPI's order:
 * "insensitive" where "sensitive" isn't set. Then the relations
 * (AtspiRelationType). */
static const struct {
  int state;
  const char* name;
  gboolean unset;
} shown_states[] = {
    {3, "busy", FALSE},
    {4, "checked", FALSE},
    {7, "editable", FALSE},
    {10, "expanded", FALSE},
    {11, "focusable", FALSE},
    {12, "focused", FALSE},
    {16, "modal", FALSE},
    {17, "multi-line", FALSE},
    {20, "pressed", FALSE},
    {23, "selected", FALSE},
    {24, "insensitive", TRUE},
    {32, "indeterminate", FALSE},
    {43, "read-only", FALSE},
};
static const struct {
  guint32 type;
  const char* name;
} shown_relations[] = {
    {2, "labelled-by"},
    {1, "label-for"},
    {18, "described-by"},
};

static GDBusConnection* bus;
/* What each connection on the bus announced, by its unique name: arrays of
 * lines. */
static GHashTable* announcements;

/* An object on the bus. */
typedef struct {
  const char* bus_name;
  const char* path;
} Object;

/* Appends `value` in quotes, with its quotes, backslashes and newlines
 * escaped. */
static void append_quoted(GString* out, const char* value) {
  g_string_append_c(out, '"');
  for (const char* c = value; *c != '\0'; ++c) {
    if (*c == '\n') {
      g_string_append(out, "\\n");
      continue;
    }
    if (*c == '"' || *c == '\\') {
      g_string_append_c(out, '\\');
    }
    g_string_append_c(out, *c);
  }
  g_string_append_c(out, '"');
}

/* Appends " <label><value, quoted>", unless `value` is empty. */
static void append_field(GString* out, const char* label, const char* value) {
  if (value != NULL && value[0] != '\0') {
    g_string_append_printf(out, " %s", label);
    append_quoted(out, value);
  }
}

/* Calls `method` of `interface` on `object`, or returns NULL. */
static GVariant* call(
    Object object,
    const char* interface,
    const char* method,
    GVariant* parameters,
    const char* reply_type) {
  return g_dbus_connection_call_sync(
      bus,
      object.bus_name,
      object.path,
      interface,
      method,
      parameters,
      G_VARIANT_TYPE(reply_type),
      G_DBUS_CALL_FLAGS_NONE,
      call_timeout_ms,
      NULL,
      NULL);
}

/* The value of a property, or NULL. */
static GVariant*
property(Object object, const char* interface, const char* name) {
  GVariant* reply = call(
      object,
      "org.freedesktop.DBus.Properties",
      "Get",
      g_variant_new("(ss)", interface, name),
      "(v)");
  if (reply == NULL) {
    return NULL;
  }
  GVariant* value = NULL;
  g_variant_get(reply, "(v)", &value);
  g_variant_unref(reply);
  return value;
}

/* A string property, or an empty string. Free it. */
static char*
string_property(Object object, const char* interface, const char* name) {
  GVariant* value = property(object, interface, name);
  if (value == NULL) {
    return g_strdup("");
  }
  char* result = g_variant_is_of_type(value, G_VARIANT_TYPE_STRING)
      ? g_variant_dup_string(value, NULL)
      : g_strdup("");
  g_variant_unref(value);
  return result;
}

/* A method's string reply, or an empty string. Free it. */
static char* string_reply(
    Object object,
    const char* interface,
    const char* method,
    GVariant* parameters) {
  GVariant* reply = call(object, interface, method, parameters, "(s)");
  if (reply == NULL) {
    return g_strdup("");
  }
  char* result = NULL;
  g_variant_get(reply, "(s)", &result);
  g_variant_unref(reply);
  return result;
}

/* One of the object's attributes, or an empty string. Free it. */
static char* attribute(Object object, const char* name) {
  GVariant* reply = call(object, ACCESSIBLE, "GetAttributes", NULL, "(a{ss})");
  if (reply == NULL) {
    return g_strdup("");
  }
  GVariant* attributes = g_variant_get_child_value(reply, 0);
  char* result = NULL;
  if (!g_variant_lookup(attributes, name, "s", &result)) {
    result = g_strdup("");
  }
  g_variant_unref(attributes);
  g_variant_unref(reply);
  return result;
}

static void append_states(GString* out, Object object) {
  GVariant* reply = call(object, ACCESSIBLE, "GetState", NULL, "(au)");
  if (reply == NULL) {
    return;
  }
  guint32 bits[2] = {0, 0};
  GVariantIter* iter = NULL;
  g_variant_get(reply, "(au)", &iter);
  guint32 word = 0;
  size_t index = 0;
  while (g_variant_iter_loop(iter, "u", &word)) {
    if (index < G_N_ELEMENTS(bits)) {
      bits[index++] = word;
    }
  }
  g_variant_iter_free(iter);
  g_variant_unref(reply);
#define IS_SET(state) ((bits[(state) / 32] & (1U << ((state) % 32))) != 0)

  GPtrArray* names = g_ptr_array_new();
  for (size_t i = 0; i < G_N_ELEMENTS(shown_states); ++i) {
    if (IS_SET(shown_states[i].state) != shown_states[i].unset) {
      g_ptr_array_add(names, (gpointer)shown_states[i].name);
    }
  }
#undef IS_SET
  if (names->len > 0) {
    g_string_append(out, " [");
    for (guint i = 0; i < names->len; ++i) {
      g_string_append_printf(
          out, "%s%s", i > 0 ? ", " : "", (const char*)names->pdata[i]);
    }
    g_string_append_c(out, ']');
  }
  g_ptr_array_free(names, TRUE);
}

/* The text, unless it is the object's name, as a label's is, with what is
 * selected, or the word the caret is at once it has moved. */
static void append_text(GString* out, Object object, const char* name) {
  static const char* const text_interface = "org.a11y.atspi.Text";
  char* text = string_reply(
      object, text_interface, "GetText", g_variant_new("(ii)", 0, -1));
  if (strcmp(text, name) != 0) {
    append_field(out, "text=", text);
  }
  g_free(text);
  GVariant* selection = call(
      object, text_interface, "GetSelection", g_variant_new("(i)", 0), "(ii)");
  if (selection != NULL) {
    int start = 0;
    int end = 0;
    g_variant_get(selection, "(ii)", &start, &end);
    g_variant_unref(selection);
    if (end > start) {
      char* selected = string_reply(
          object, text_interface, "GetText", g_variant_new("(ii)", start, end));
      append_field(out, "selected=", selected);
      g_free(selected);
    }
  }
  GVariant* caret = property(object, text_interface, "CaretOffset");
  if (caret == NULL) {
    return;
  }
  const int offset = g_variant_is_of_type(caret, G_VARIANT_TYPE_INT32)
      ? g_variant_get_int32(caret)
      : 0;
  g_variant_unref(caret);
  if (offset <= 0) {
    return;
  }
  /* AT-SPI's granularities: char, word, sentence, line, paragraph. */
  static const guint32 granularity_word = 1;
  GVariant* reply = call(
      object,
      text_interface,
      "GetStringAtOffset",
      g_variant_new("(iu)", offset, granularity_word),
      "(sii)");
  if (reply != NULL) {
    const char* word = NULL;
    g_variant_get(reply, "(&sii)", &word, NULL, NULL);
    append_field(out, "word-at-caret=", word);
    g_variant_unref(reply);
  }
}

static double number_property(Object object, const char* name) {
  GVariant* value = property(object, "org.a11y.atspi.Value", name);
  if (value == NULL) {
    return 0;
  }
  const double result = g_variant_is_of_type(value, G_VARIANT_TYPE_DOUBLE)
      ? g_variant_get_double(value)
      : 0;
  g_variant_unref(value);
  return result;
}

/* Appends a number as C++'s streams write a double: up to 6 significant
 * digits. */
static void append_number(GString* out, double value) {
  g_string_append_printf(out, "%g", value);
}

static void append_value(GString* out, Object object) {
  g_string_append(out, " value=");
  append_number(out, number_property(object, "CurrentValue"));
  g_string_append(out, " [");
  append_number(out, number_property(object, "MinimumValue"));
  g_string_append(out, ", ");
  append_number(out, number_property(object, "MaximumValue"));
  g_string_append_c(out, ']');
  char* text = string_property(object, "org.a11y.atspi.Value", "Text");
  append_field(out, "value-text=", text);
  g_free(text);
}

static void append_actions(GString* out, Object object) {
  GVariant* reply =
      call(object, "org.a11y.atspi.Action", "GetActions", NULL, "(a(sss))");
  if (reply == NULL) {
    return;
  }
  GVariantIter* iter = NULL;
  g_variant_get(reply, "(a(sss))", &iter);
  const char* name = NULL;
  gboolean first = TRUE;
  while (g_variant_iter_loop(iter, "(&sss)", &name, NULL, NULL)) {
    /* Whether a password's text offers it follows what the display's
     * clipboard holds, not the app. */
    if (strcmp(name, "clipboard.paste") == 0) {
      continue;
    }
    g_string_append(out, first ? " actions=" : ",");
    g_string_append(out, name);
    first = FALSE;
  }
  g_variant_iter_free(iter);
  g_variant_unref(reply);
}

static void append_relations(GString* out, Object object) {
  GVariant* reply =
      call(object, ACCESSIBLE, "GetRelationSet", NULL, "(a(ua(so)))");
  if (reply == NULL) {
    return;
  }
  GVariantIter* relations = NULL;
  g_variant_get(reply, "(a(ua(so)))", &relations);
  guint32 type = 0;
  GVariantIter* targets = NULL;
  while (g_variant_iter_loop(relations, "(ua(so))", &type, &targets)) {
    const char* relation = NULL;
    for (size_t i = 0; i < G_N_ELEMENTS(shown_relations); ++i) {
      if (shown_relations[i].type == type) {
        relation = shown_relations[i].name;
      }
    }
    if (relation == NULL) {
      continue;
    }
    char* label = g_strconcat(relation, "=", NULL);
    const char* bus_name = NULL;
    const char* path = NULL;
    while (g_variant_iter_loop(targets, "(&s&o)", &bus_name, &path)) {
      char* name =
          string_property((Object){bus_name, path}, ACCESSIBLE, "Name");
      append_field(out, label, name);
      g_free(name);
    }
    g_free(label);
  }
  g_variant_iter_free(relations);
  g_variant_unref(reply);
}

static gboolean has_interface(GVariant* interfaces, const char* name) {
  GVariantIter iter;
  const char* each = NULL;
  g_variant_iter_init(&iter, interfaces);
  while (g_variant_iter_next(&iter, "&s", &each)) {
    if (strcmp(each, name) == 0) {
      return TRUE;
    }
  }
  return FALSE;
}

/* Appends `object`'s line, at `depth`, then its children's. */
static void append_object(GString* out, Object object, int depth) {
  for (int i = 0; i < depth; ++i) {
    g_string_append(out, "  ");
  }
  char* role = string_reply(object, ACCESSIBLE, "GetRoleName", NULL);
  g_string_append(out, role);
  g_free(role);
  char* name = string_property(object, ACCESSIBLE, "Name");
  append_field(out, "", name);
  char* description = string_property(object, ACCESSIBLE, "Description");
  append_field(out, "description=", description);
  g_free(description);
  append_states(out, object);
  char* placeholder = attribute(object, "placeholder-text");
  append_field(out, "placeholder=", placeholder);
  g_free(placeholder);

  GVariant* reply = call(object, ACCESSIBLE, "GetInterfaces", NULL, "(as)");
  if (reply != NULL) {
    GVariant* interfaces = g_variant_get_child_value(reply, 0);
    if (has_interface(interfaces, "org.a11y.atspi.Text")) {
      append_text(out, object, name);
    }
    if (has_interface(interfaces, "org.a11y.atspi.Value")) {
      append_value(out, object);
    }
    if (has_interface(interfaces, "org.a11y.atspi.Action")) {
      append_actions(out, object);
    }
    g_variant_unref(interfaces);
    g_variant_unref(reply);
  }
  g_free(name);
  append_relations(out, object);
  g_string_append_c(out, '\n');

  GVariant* children = call(object, ACCESSIBLE, "GetChildren", NULL, "(a(so))");
  if (children == NULL) {
    return;
  }
  GVariantIter* iter = NULL;
  g_variant_get(children, "(a(so))", &iter);
  const char* bus_name = NULL;
  const char* path = NULL;
  while (g_variant_iter_loop(iter, "(&s&o)", &bus_name, &path)) {
    append_object(out, (Object){bus_name, path}, depth + 1);
  }
  g_variant_iter_free(iter);
  g_variant_unref(children);
}

static GVariant*
call_bus(const char* method, GVariant* parameters, const char* reply_type) {
  return call(
      (Object){"org.freedesktop.DBus", "/org/freedesktop/DBus"},
      "org.freedesktop.DBus",
      method,
      parameters,
      reply_type);
}

/* The unique name of the connection process `pid` has on the bus, or NULL.
 * Free it. */
static char* find_application(guint32 pid) {
  GVariant* names = call_bus("ListNames", NULL, "(as)");
  if (names == NULL) {
    return NULL;
  }
  char* result = NULL;
  GVariantIter* iter = NULL;
  g_variant_get(names, "(as)", &iter);
  const char* name = NULL;
  while (result == NULL && g_variant_iter_loop(iter, "&s", &name)) {
    if (name[0] != ':') {
      continue;
    }
    GVariant* reply = call_bus(
        "GetConnectionUnixProcessID", g_variant_new("(s)", name), "(u)");
    if (reply == NULL) {
      continue;
    }
    guint32 owner = 0;
    g_variant_get(reply, "(u)", &owner);
    g_variant_unref(reply);
    if (owner == pid) {
      result = g_strdup(name);
    }
  }
  g_variant_iter_free(iter);
  g_variant_unref(names);
  return result;
}

/* Saves the tree of process `pid`'s app to `file`. Returns why it could not,
 * or NULL. */
static const char* save_tree(guint32 pid, const char* file) {
  char* application = find_application(pid);
  if (application == NULL) {
    return "the app is not on the accessibility bus";
  }
  GString* out = g_string_new(NULL);
  append_object(out, (Object){application, ROOT_PATH}, 0);
  /* What it announced before it answered, which the bus sent before its
   * answers. */
  while (g_main_context_iteration(NULL, FALSE)) {
  }
  GPtrArray* announced = g_hash_table_lookup(announcements, application);
  if (announced != NULL && announced->len > 0) {
    g_string_append(out, "\nannouncements:\n");
    for (guint i = 0; i < announced->len; ++i) {
      g_string_append_printf(out, "  %s\n", (const char*)announced->pdata[i]);
    }
  }
  g_free(application);
  const gboolean saved =
      g_file_set_contents(file, out->str, (gssize)out->len, NULL);
  g_string_free(out, TRUE);
  return saved ? NULL : "the tree could not be saved";
}

static void on_announcement(
    GDBusConnection* connection,
    const char* sender,
    const char* path,
    const char* interface,
    const char* signal,
    GVariant* parameters,
    gpointer data) {
  /* (detail, politeness, unused, message, properties), with AT-SPI's
   * politeness: 1 is polite, 2 assertive. */
  if (!g_variant_is_of_type(parameters, G_VARIANT_TYPE("(siiva{sv})"))) {
    return;
  }
  gint32 politeness = 0;
  GVariant* message = NULL;
  g_variant_get(
      parameters, "(&siiv@a{sv})", NULL, &politeness, NULL, &message, NULL);
  if (g_variant_is_of_type(message, G_VARIANT_TYPE_STRING)) {
    GString* line = g_string_new(politeness == 2 ? "assertive " : "polite ");
    append_quoted(line, g_variant_get_string(message, NULL));
    GPtrArray* announced = g_hash_table_lookup(announcements, sender);
    if (announced == NULL) {
      announced = g_ptr_array_new_with_free_func(g_free);
      g_hash_table_insert(announcements, g_strdup(sender), announced);
    }
    g_ptr_array_add(announced, g_string_free(line, FALSE));
  }
  g_variant_unref(message);
}

static void on_line(GObject* source, GAsyncResult* result, gpointer loop) {
  GDataInputStream* input = G_DATA_INPUT_STREAM(source);
  char* line =
      g_data_input_stream_read_line_finish_utf8(input, result, NULL, NULL);
  if (line == NULL) {
    g_main_loop_quit(loop);
    return;
  }
  guint32 pid = 0;
  int file_start = 0;
  const char* refusal = NULL;
  if (sscanf(line, "tree %u %n", &pid, &file_start) == 1 && file_start > 0 &&
      line[file_start] != '\0') {
    refusal = save_tree(pid, line + file_start);
  } else {
    refusal = "there is no such command";
  }
  if (refusal != NULL) {
    printf("error %s\n", refusal);
  } else {
    printf("ok\n");
  }
  fflush(stdout);
  g_free(line);
  g_data_input_stream_read_line_async(
      input, G_PRIORITY_DEFAULT, NULL, on_line, loop);
}

int main(int argc, char* argv[]) {
  if (argc != 2) {
    fprintf(stderr, "usage: %s <accessibility bus address>\n", argv[0]);
    return 2;
  }
  GError* error = NULL;
  bus = g_dbus_connection_new_for_address_sync(
      argv[1],
      G_DBUS_CONNECTION_FLAGS_AUTHENTICATION_CLIENT |
          G_DBUS_CONNECTION_FLAGS_MESSAGE_BUS_CONNECTION,
      NULL,
      NULL,
      &error);
  if (bus == NULL) {
    fprintf(stderr, "no accessibility bus: %s\n", error->message);
    return 1;
  }
  announcements = g_hash_table_new_full(
      g_str_hash, g_str_equal, g_free, (GDestroyNotify)g_ptr_array_unref);
  g_dbus_connection_signal_subscribe(
      bus,
      NULL,
      "org.a11y.atspi.Event.Object",
      "Announcement",
      NULL,
      NULL,
      G_DBUS_SIGNAL_FLAGS_NONE,
      on_announcement,
      NULL,
      NULL);
  /* The bus has its match rule once it answers after it. */
  GVariant* id = call_bus("GetId", NULL, "(s)");
  if (id == NULL) {
    fprintf(stderr, "the accessibility bus does not answer\n");
    return 1;
  }
  g_variant_unref(id);
  GMainLoop* loop = g_main_loop_new(NULL, FALSE);
  GDataInputStream* input =
      g_data_input_stream_new(g_unix_input_stream_new(0, FALSE));
  g_data_input_stream_read_line_async(
      input, G_PRIORITY_DEFAULT, NULL, on_line, loop);
  /* Ready once it records what the apps announce. */
  printf("ready\n");
  fflush(stdout);
  g_main_loop_run(loop);
  return 0;
}
