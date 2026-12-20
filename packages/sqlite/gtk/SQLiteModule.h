#pragma once

#include "Connection.h"

#include <RNGtkSQLiteSpec/RNGtkSQLiteSpecJSI.h>
#include <React/Bridging.h>

#include <map>
#include <memory>
#include <string>

namespace facebook::react {

// What a query gave, as JavaScript gets it: {columns, rows, changes,
// lastInsertRowId}, with each BLOB a Uint8Array.
template <>
struct Bridging<rngtk::sqlite::QueryResult> {
  static jsi::Object toJs(
      jsi::Runtime& rt,
      const rngtk::sqlite::QueryResult& result);
};

} // namespace facebook::react

namespace rngtk::sqlite {

// src/NativeSQLite.ts: databases, in the app's data directory, by a number
// each that JavaScript holds while they're open. Its synchronous methods run
// on the JavaScript thread, and the others on GIO's worker threads, each as a
// background task, so a write the app starts as its window closes is written
// before it ends. A connection runs one statement at a time, whichever
// thread asks.
class SQLiteModule : public facebook::react::NativeSQLiteCxxSpec<SQLiteModule> {
 public:
  explicit SQLiteModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

  double open(facebook::jsi::Runtime& rt, const std::string& name);
  void close(facebook::jsi::Runtime& rt, double database);
  void remove(facebook::jsi::Runtime& rt, const std::string& name);
  facebook::react::AsyncPromise<>
  exec(facebook::jsi::Runtime& rt, double database, std::string sql);
  void
  execSync(facebook::jsi::Runtime& rt, double database, const std::string& sql);
  facebook::react::AsyncPromise<QueryResult> query(
      facebook::jsi::Runtime& rt,
      double database,
      std::string sql,
      facebook::jsi::Object params,
      bool firstOnly);
  QueryResult querySync(
      facebook::jsi::Runtime& rt,
      double database,
      const std::string& sql,
      facebook::jsi::Object params,
      bool firstOnly,
      bool readOnly);

 private:
  // The open database's connection, or throws.
  std::shared_ptr<Connection> connection(
      facebook::jsi::Runtime& rt,
      double database);

  // The open databases, by their numbers. JavaScript's thread only.
  std::map<int, std::shared_ptr<Connection>> connections_;
  int nextDatabase_ = 1;
};

} // namespace rngtk::sqlite
