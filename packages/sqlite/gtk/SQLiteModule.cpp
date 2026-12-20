#include "SQLiteModule.h"

#include <gio/gio.h>
#include <glib/gstdio.h>
#include <rngtk/AppDirectories.h>
#include <rngtk/BackgroundTask.h>

#include <cerrno>
#include <cmath>
#include <functional>
#include <utility>

namespace facebook::react {

namespace {

// A BLOB's bytes, which JavaScript's ArrayBuffer holds without a copy.
class BlobBuffer : public jsi::MutableBuffer {
 public:
  explicit BlobBuffer(rngtk::sqlite::Blob bytes) : bytes_(std::move(bytes)) {}

  size_t size() const override {
    return bytes_.size();
  }
  uint8_t* data() override {
    return bytes_.data();
  }

 private:
  rngtk::sqlite::Blob bytes_;
};

} // namespace

jsi::Object Bridging<rngtk::sqlite::QueryResult>::toJs(
    jsi::Runtime& rt,
    const rngtk::sqlite::QueryResult& result) {
  std::optional<jsi::Function> uint8Array;
  const auto valueOf = [&](const rngtk::sqlite::Value& value) -> jsi::Value {
    if (const auto* number = std::get_if<int64_t>(&value)) {
      return static_cast<double>(*number);
    }
    if (const auto* number = std::get_if<double>(&value)) {
      return *number;
    }
    if (const auto* text = std::get_if<std::string>(&value)) {
      return jsi::String::createFromUtf8(rt, *text);
    }
    if (const auto* bytes = std::get_if<rngtk::sqlite::Blob>(&value)) {
      if (!uint8Array.has_value()) {
        uint8Array = rt.global().getPropertyAsFunction(rt, "Uint8Array");
      }
      return uint8Array->callAsConstructor(
          rt, jsi::ArrayBuffer(rt, std::make_shared<BlobBuffer>(*bytes)));
    }
    return jsi::Value::null();
  };

  jsi::Array columns(rt, result.columns.size());
  for (size_t index = 0; index < result.columns.size(); ++index) {
    columns.setValueAtIndex(
        rt, index, jsi::String::createFromUtf8(rt, result.columns[index]));
  }
  jsi::Array rows(rt, result.rows.size());
  for (size_t index = 0; index < result.rows.size(); ++index) {
    const auto& values = result.rows[index];
    jsi::Array row(rt, values.size());
    for (size_t column = 0; column < values.size(); ++column) {
      row.setValueAtIndex(rt, column, valueOf(values[column]));
    }
    rows.setValueAtIndex(rt, index, std::move(row));
  }
  jsi::Object object(rt);
  object.setProperty(rt, "columns", std::move(columns));
  object.setProperty(rt, "rows", std::move(rows));
  object.setProperty(rt, "changes", static_cast<double>(result.changes));
  object.setProperty(
      rt, "lastInsertRowId", static_cast<double>(result.lastInsertRowId));
  return object;
}

} // namespace facebook::react

namespace rngtk::sqlite {

using namespace facebook;
using namespace facebook::react;

namespace {

// The largest integer a JavaScript number holds exactly.
constexpr double kMaxSafeInteger = 9007199254740991.0;

const char* const kMemory = ":memory:";

// Runs work on one of GIO's worker threads, which settles the promise, as it
// blocks there, as a background task, so a write the app starts as its window
// closes is written before it ends.
void runInThread(
    const std::shared_ptr<CallInvoker>& jsInvoker,
    std::function<void()> work) {
  g_autoptr(GTask) task = g_task_new(nullptr, nullptr, nullptr, nullptr);
  g_task_set_task_data(
      task,
      new std::function<void()>([task = BackgroundTask(jsInvoker),
                                 work = std::move(work)] { work(); }),
      [](gpointer work) { delete static_cast<std::function<void()>*>(work); });
  g_task_run_in_thread(
      task,
      [](GTask* task,
         gpointer /*source*/,
         gpointer work,
         GCancellable* /*cancellable*/) {
        (*static_cast<std::function<void()>*>(work))();
        g_task_return_boolean(task, TRUE);
      });
}

// The path of the database the name names, in the app's data directory, which
// it makes if it's missing, or ":memory:".
std::string pathOf(jsi::Runtime& rt, const std::string& name) {
  if (name == kMemory) {
    return name;
  }
  if (name.empty() || name == "." || name == ".." ||
      name.find('/') != std::string::npos ||
      name.find('\0') != std::string::npos) {
    throw jsi::JSError(
        rt,
        "Not a database's name: \"" + name +
            "\". Name one such as \"app.db\", which is in the app's data directory, or \":memory:\"");
  }
  const std::string directory = appDataDirectory() + "/databases";
  if (g_mkdir_with_parents(directory.c_str(), 0700) != 0) {
    throw jsi::JSError(
        rt, "Can't make the directory " + directory + ": " + g_strerror(errno));
  }
  return directory + "/" + name;
}

// The value JavaScript gives SQLite to bind, which `parameter` names.
Value valueOf(
    jsi::Runtime& rt,
    const jsi::Value& value,
    const std::string& parameter) {
  if (value.isNull()) {
    return nullptr;
  }
  if (value.isBool()) {
    return int64_t{value.getBool() ? 1 : 0};
  }
  if (value.isNumber()) {
    const double number = value.getNumber();
    if (std::trunc(number) == number && std::abs(number) <= kMaxSafeInteger) {
      return static_cast<int64_t>(number);
    }
    return number;
  }
  if (value.isString()) {
    return value.getString(rt).utf8(rt);
  }
  if (value.isObject()) {
    jsi::Object object = value.getObject(rt);
    if (object.isArrayBuffer(rt)) {
      jsi::ArrayBuffer buffer = object.getArrayBuffer(rt);
      const uint8_t* data = buffer.data(rt);
      return Blob(data, data + buffer.size(rt));
    }
    // A Uint8Array, or another view of an ArrayBuffer.
    jsi::Value buffer = object.getProperty(rt, "buffer");
    if (buffer.isObject() && buffer.getObject(rt).isArrayBuffer(rt)) {
      jsi::ArrayBuffer bytes = buffer.getObject(rt).getArrayBuffer(rt);
      const auto offset =
          static_cast<size_t>(object.getProperty(rt, "byteOffset").asNumber());
      const auto length =
          static_cast<size_t>(object.getProperty(rt, "byteLength").asNumber());
      const uint8_t* data = bytes.data(rt) + offset;
      return Blob(data, data + length);
    }
  }
  throw jsi::JSError(
      rt,
      "Can't bind " + parameter +
          ": SQLite takes null, a boolean, a number, a string or a Uint8Array");
}

// The parameters: an array of values, or an object of them by name.
Params paramsOf(jsi::Runtime& rt, const jsi::Object& object) {
  Params params;
  if (object.isArray(rt)) {
    jsi::Array values = object.getArray(rt);
    const size_t count = values.size(rt);
    params.positional.reserve(count);
    for (size_t index = 0; index < count; ++index) {
      params.positional.push_back(valueOf(
          rt,
          values.getValueAtIndex(rt, index),
          "parameter " + std::to_string(index + 1)));
    }
    return params;
  }
  params.byName = true;
  jsi::Array names = object.getPropertyNames(rt);
  const size_t count = names.size(rt);
  for (size_t index = 0; index < count; ++index) {
    std::string name = names.getValueAtIndex(rt, index).getString(rt).utf8(rt);
    Value value =
        valueOf(rt, object.getProperty(rt, name.c_str()), "parameter " + name);
    params.named.emplace(std::move(name), std::move(value));
  }
  return params;
}

} // namespace

SQLiteModule::SQLiteModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeSQLiteCxxSpec(std::move(jsInvoker)) {}

double SQLiteModule::open(jsi::Runtime& rt, const std::string& name) {
  std::shared_ptr<Connection> connection;
  try {
    connection = std::make_shared<Connection>(pathOf(rt, name));
  } catch (const SQLiteError& error) {
    throw jsi::JSError(rt, "Can't open " + name + ": " + error.what());
  }
  const int database = nextDatabase_++;
  connections_.emplace(database, std::move(connection));
  return database;
}

void SQLiteModule::close(jsi::Runtime& /*rt*/, double database) {
  // Closed once work that runs has finished with it.
  connections_.erase(static_cast<int>(database));
}

void SQLiteModule::remove(jsi::Runtime& rt, const std::string& name) {
  if (name == kMemory) {
    throw jsi::JSError(rt, "A database in memory has no file to delete");
  }
  const std::string path = pathOf(rt, name);
  for (const auto& [database, connection] : connections_) {
    if (connection->path() == path) {
      throw jsi::JSError(rt, "Close " + name + " before deleting it");
    }
  }
  // With the files SQLite keeps next to it.
  for (const char* suffix : {"", "-wal", "-shm", "-journal"}) {
    const std::string file = path + suffix;
    // Qualified, as g_remove may be a macro for remove, which this shadows.
    if (::g_remove(file.c_str()) != 0 && errno != ENOENT) {
      throw jsi::JSError(rt, "Can't delete " + file + ": " + g_strerror(errno));
    }
  }
}

AsyncPromise<>
SQLiteModule::exec(jsi::Runtime& rt, double database, std::string sql) {
  AsyncPromise<> promise(rt, jsInvoker_);
  runInThread(
      jsInvoker_,
      [connection = connection(rt, database),
       sql = std::move(sql),
       promise]() mutable {
        try {
          connection->exec(sql);
          promise.resolve();
        } catch (const std::exception& error) {
          promise.reject(Error(error.what()));
        }
      });
  return promise;
}

void SQLiteModule::execSync(
    jsi::Runtime& rt,
    double database,
    const std::string& sql) {
  try {
    connection(rt, database)->exec(sql);
  } catch (const SQLiteError& error) {
    throw jsi::JSError(rt, error.what());
  }
}

AsyncPromise<QueryResult> SQLiteModule::query(
    jsi::Runtime& rt,
    double database,
    std::string sql,
    jsi::Object params,
    bool firstOnly) {
  AsyncPromise<QueryResult> promise(rt, jsInvoker_);
  runInThread(
      jsInvoker_,
      [connection = connection(rt, database),
       sql = std::move(sql),
       params = paramsOf(rt, params),
       firstOnly,
       promise]() mutable {
        try {
          promise.resolve(connection->query(sql, params, firstOnly));
        } catch (const std::exception& error) {
          promise.reject(Error(error.what()));
        }
      });
  return promise;
}

QueryResult SQLiteModule::querySync(
    jsi::Runtime& rt,
    double database,
    const std::string& sql,
    jsi::Object params,
    bool firstOnly,
    bool readOnly) {
  std::shared_ptr<Connection> open = connection(rt, database);
  const Params bound = paramsOf(rt, params);
  try {
    return open->query(sql, bound, firstOnly, readOnly);
  } catch (const SQLiteError& error) {
    throw jsi::JSError(rt, error.what());
  }
}

std::shared_ptr<Connection> SQLiteModule::connection(
    jsi::Runtime& rt,
    double database) {
  const auto found = connections_.find(static_cast<int>(database));
  if (found == connections_.end()) {
    throw jsi::JSError(rt, "The database is closed");
  }
  return found->second;
}

} // namespace rngtk::sqlite
