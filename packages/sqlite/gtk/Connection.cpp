#include "Connection.h"

#include <cstring>
#include <string_view>
#include <unordered_set>

namespace rngtk::sqlite {

namespace {

// How many prepared statements a connection keeps.
constexpr size_t kKeptStatements = 32;

// How long a statement waits for another connection's lock, in milliseconds,
// before it fails with "database is locked".
constexpr int kBusyTimeout = 5000;

// Whether the SQL has nothing but spaces, comments and semicolons, which
// SQLite compiles to no statement.
bool hasNoStatement(const char* sql) {
  while (*sql != '\0') {
    if (*sql == ' ' || *sql == '\t' || *sql == '\n' || *sql == '\r' ||
        *sql == '\f' || *sql == ';') {
      ++sql;
    } else if (std::strncmp(sql, "--", 2) == 0) {
      sql += std::strcspn(sql, "\n");
    } else if (std::strncmp(sql, "/*", 2) == 0) {
      const char* end = std::strstr(sql + 2, "*/");
      if (end == nullptr) {
        return true;
      }
      sql = end + 2;
    } else {
      return false;
    }
  }
  return true;
}

// The value in the row's column.
Value columnValue(sqlite3_stmt* statement, int column) {
  switch (sqlite3_column_type(statement, column)) {
    case SQLITE_INTEGER:
      return static_cast<int64_t>(sqlite3_column_int64(statement, column));
    case SQLITE_FLOAT:
      return sqlite3_column_double(statement, column);
    case SQLITE_TEXT: {
      const auto* text =
          reinterpret_cast<const char*>(sqlite3_column_text(statement, column));
      return std::string(text, sqlite3_column_bytes(statement, column));
    }
    case SQLITE_BLOB: {
      const auto* bytes =
          static_cast<const uint8_t*>(sqlite3_column_blob(statement, column));
      return Blob(bytes, bytes + sqlite3_column_bytes(statement, column));
    }
    default:
      return nullptr;
  }
}

// Binds the value, which the parameters keep until the statement is reset.
int bindValue(sqlite3_stmt* statement, int index, const Value& value) {
  if (const auto* number = std::get_if<int64_t>(&value)) {
    return sqlite3_bind_int64(statement, index, *number);
  }
  if (const auto* number = std::get_if<double>(&value)) {
    return sqlite3_bind_double(statement, index, *number);
  }
  if (const auto* text = std::get_if<std::string>(&value)) {
    return sqlite3_bind_text64(
        statement,
        index,
        text->data(),
        text->size(),
        SQLITE_STATIC,
        SQLITE_UTF8);
  }
  if (const auto* bytes = std::get_if<Blob>(&value)) {
    // An empty BLOB, which a null pointer would make NULL.
    if (bytes->empty()) {
      return sqlite3_bind_zeroblob(statement, index, 0);
    }
    return sqlite3_bind_blob64(
        statement, index, bytes->data(), bytes->size(), SQLITE_STATIC);
  }
  return sqlite3_bind_null(statement, index);
}

} // namespace

Connection::Connection(std::string path) : path_(std::move(path)) {
  sqlite3* db = nullptr;
  const int opened = sqlite3_open_v2(
      path_.c_str(), &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, nullptr);
  db_.reset(db);
  if (db == nullptr) {
    throw SQLiteError(sqlite3_errstr(opened));
  }
  if (opened != SQLITE_OK) {
    fail();
  }
  sqlite3_busy_timeout(db, kBusyTimeout);
  // Write-ahead logging, so reading doesn't wait for writing, and writing is
  // faster. A database in memory keeps its own.
  if (path_ != ":memory:") {
    exec("PRAGMA journal_mode = WAL");
  }
}

void Connection::exec(const std::string& sql) {
  std::lock_guard lock(mutex_);
  char* message = nullptr;
  if (sqlite3_exec(db_.get(), sql.c_str(), nullptr, nullptr, &message) !=
      SQLITE_OK) {
    std::string error =
        message != nullptr ? message : sqlite3_errmsg(db_.get());
    sqlite3_free(message);
    throw SQLiteError(error);
  }
}

QueryResult Connection::query(
    const std::string& sql,
    const Params& params,
    bool firstOnly,
    bool readOnly) {
  std::lock_guard lock(mutex_);
  Statement statement = take(sql);
  sqlite3_stmt* raw = statement.get();
  QueryResult result;
  try {
    if (readOnly && sqlite3_stmt_readonly(raw) == 0) {
      throw SQLiteError(
          "A transaction is open on the database: run statements that write on its tx");
    }
    bind(raw, params);
    const int columns = sqlite3_column_count(raw);
    result.columns.reserve(columns);
    for (int column = 0; column < columns; ++column) {
      const char* name = sqlite3_column_name(raw, column);
      result.columns.emplace_back(name != nullptr ? name : "");
    }
    int stepped = SQLITE_DONE;
    while ((stepped = sqlite3_step(raw)) == SQLITE_ROW) {
      std::vector<Value>& row = result.rows.emplace_back();
      row.reserve(columns);
      for (int column = 0; column < columns; ++column) {
        row.push_back(columnValue(raw, column));
      }
      if (firstOnly) {
        break;
      }
    }
    // Reset, as one that writes with RETURNING, stopped at its first row,
    // counts its changes only then.
    if ((stepped != SQLITE_ROW && stepped != SQLITE_DONE) ||
        sqlite3_reset(raw) != SQLITE_OK) {
      fail();
    }
    // What a statement that reads only, BEGIN and COMMIT among them, changed
    // is nothing, rather than what the last that wrote changed.
    result.changes =
        sqlite3_stmt_readonly(raw) != 0 ? 0 : sqlite3_changes64(db_.get());
    result.lastInsertRowId = sqlite3_last_insert_rowid(db_.get());
  } catch (...) {
    keep(sql, std::move(statement));
    throw;
  }
  keep(sql, std::move(statement));
  return result;
}

Connection::Statement Connection::take(const std::string& sql) {
  for (auto kept = statements_.begin(); kept != statements_.end(); ++kept) {
    if (kept->first == sql) {
      Statement statement = std::move(kept->second);
      statements_.erase(kept);
      return statement;
    }
  }
  sqlite3_stmt* raw = nullptr;
  const char* rest = nullptr;
  if (sqlite3_prepare_v3(
          db_.get(),
          sql.c_str(),
          static_cast<int>(sql.size() + 1),
          SQLITE_PREPARE_PERSISTENT,
          &raw,
          &rest) != SQLITE_OK) {
    fail();
  }
  Statement statement(raw);
  if (raw == nullptr) {
    throw SQLiteError("The SQL has no statement");
  }
  // What follows the statement would not run.
  if (rest != nullptr && !hasNoStatement(rest)) {
    throw SQLiteError(
        "The SQL has more than one statement: run them with exec, or one at a time");
  }
  return statement;
}

void Connection::keep(const std::string& sql, Statement statement) {
  sqlite3_reset(statement.get());
  sqlite3_clear_bindings(statement.get());
  statements_.emplace_front(sql, std::move(statement));
  if (statements_.size() > kKeptStatements) {
    statements_.pop_back();
  }
}

void Connection::bind(sqlite3_stmt* statement, const Params& params) {
  const int count = sqlite3_bind_parameter_count(statement);
  if (!params.byName &&
      params.positional.size() != static_cast<size_t>(count)) {
    throw SQLiteError(
        "The statement has " + std::to_string(count) + " parameters, and got " +
        std::to_string(params.positional.size()) + " values");
  }
  // The names the statement has values for.
  std::unordered_set<std::string_view> named;
  for (int index = 1; index <= count; ++index) {
    const Value* value = nullptr;
    if (params.byName) {
      const char* name = sqlite3_bind_parameter_name(statement, index);
      if (name == nullptr) {
        throw SQLiteError(
            "The statement has a parameter without a name, which takes an array of values");
      }
      // Without its prefix.
      const auto found = params.named.find(name + 1);
      if (found == params.named.end()) {
        throw SQLiteError(
            std::string("No value for the parameter ") + name + ": give " +
            (name + 1) + " a value, or null");
      }
      value = &found->second;
      named.insert(found->first);
    } else {
      value = &params.positional[index - 1];
    }
    if (bindValue(statement, index, *value) != SQLITE_OK) {
      fail();
    }
  }
  // A name the statement doesn't have, which is likely a mistake.
  if (named.size() < params.named.size()) {
    for (const auto& [name, value] : params.named) {
      if (!named.contains(name)) {
        throw SQLiteError("The statement has no parameter named " + name);
      }
    }
  }
}

void Connection::fail() {
  throw SQLiteError(sqlite3_errmsg(db_.get()));
}

} // namespace rngtk::sqlite
