#pragma once

#include <sqlite3.h>

#include <cstddef>
#include <cstdint>
#include <list>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <utility>
#include <variant>
#include <vector>

namespace rngtk::sqlite {

// What SQLite stores: NULL, an INTEGER, a REAL, TEXT, or a BLOB.
using Blob = std::vector<uint8_t>;
using Value = std::variant<std::nullptr_t, int64_t, double, std::string, Blob>;

// What a statement binds: its parameters by position, or by their names
// without their prefixes (:name, $name or @name).
struct Params {
  bool byName = false;
  std::vector<Value> positional;
  std::unordered_map<std::string, Value> named;
};

// What a statement gave: its columns' names, its rows, as many rows as it
// changed, and the last row ID the connection inserted.
struct QueryResult {
  std::vector<std::string> columns;
  std::vector<std::vector<Value>> rows;
  int64_t changes = 0;
  int64_t lastInsertRowId = 0;
};

// An error SQLite reports, with its message, such as "no such table: notes".
class SQLiteError : public std::runtime_error {
 public:
  using std::runtime_error::runtime_error;
};

// A connection to a database, which any thread uses, one statement at a time.
// It keeps the statements it last ran prepared, by their SQL, so a statement
// run again, as an app runs the same queries with other parameters, isn't
// compiled again. Throws SQLiteError.
class Connection {
 public:
  // Opens the database at the path, or ":memory:", making it if it's missing.
  explicit Connection(std::string path);
  Connection(const Connection&) = delete;
  Connection& operator=(const Connection&) = delete;

  const std::string& path() const {
    return path_;
  }

  // Runs the statements, as many as the SQL has.
  void exec(const std::string& sql);
  // Runs one statement, for its first row only if `firstOnly`. If
  // `readOnly`, throws for one that writes, rather than running it.
  QueryResult query(
      const std::string& sql,
      const Params& params,
      bool firstOnly,
      bool readOnly = false);

 private:
  struct Close {
    void operator()(sqlite3* db) const {
      sqlite3_close_v2(db);
    }
  };
  struct Finalize {
    void operator()(sqlite3_stmt* statement) const {
      sqlite3_finalize(statement);
    }
  };
  using Statement = std::unique_ptr<sqlite3_stmt, Finalize>;

  // The statement, prepared, from those kept or compiled now.
  Statement take(const std::string& sql);
  // Keeps the statement, reset, for when its SQL runs again.
  void keep(const std::string& sql, Statement statement);
  void bind(sqlite3_stmt* statement, const Params& params);
  [[noreturn]] void fail();

  std::string path_;
  std::mutex mutex_;
  // Declared before the statements, which are finalized first.
  std::unique_ptr<sqlite3, Close> db_;
  // The statements last run, the most recent first.
  std::list<std::pair<std::string, Statement>> statements_;
};

} // namespace rngtk::sqlite
