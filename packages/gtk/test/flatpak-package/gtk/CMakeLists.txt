find_package(PkgConfig REQUIRED)
pkg_check_modules(ANSWER REQUIRED IMPORTED_TARGET answer)

add_library(flatpak_package STATIC FlatpakPackage.cpp)
target_include_directories(flatpak_package PUBLIC include)
target_link_libraries(flatpak_package PUBLIC rngtk::host PRIVATE PkgConfig::ANSWER)
