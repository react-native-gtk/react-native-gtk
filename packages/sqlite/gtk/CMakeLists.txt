# The SQLite package, which apps link: rngtk::sqlite, built with the host it
# links, rngtk::host, its codegen library, react_codegen_RNGtkSQLiteSpec,
# which generate-gtk generates, and SQLite, which GNOME's runtime has.

# 3.37 has sqlite3_changes64.
find_package(PkgConfig REQUIRED)
pkg_check_modules(SQLITE3 REQUIRED IMPORTED_TARGET sqlite3>=3.37)

add_library(rngtk_sqlite STATIC
  Connection.cpp
  SQLiteModule.cpp
  SQLitePackage.cpp)
add_library(rngtk::sqlite ALIAS rngtk_sqlite)
target_include_directories(rngtk_sqlite PUBLIC include)
target_link_libraries(rngtk_sqlite
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkSQLiteSpec PkgConfig::SQLITE3)
target_compile_definitions(rngtk_sqlite
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_sqlite PRIVATE -Wall -Werror)
