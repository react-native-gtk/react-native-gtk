# The driver's accessibility reader, which reads the apps' accessibility trees
# over AT-SPI, as assistive technologies do.
find_package(PkgConfig REQUIRED)
pkg_check_modules(GIO REQUIRED IMPORTED_TARGET gio-unix-2.0)

add_executable(rngtk-accessibility-reader reader.c)
target_compile_options(rngtk-accessibility-reader PRIVATE -Wall -Werror)
target_link_libraries(rngtk-accessibility-reader PRIVATE PkgConfig::GIO)
