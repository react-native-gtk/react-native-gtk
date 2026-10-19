# The Adwaita package, built with the host it links: rngtk::host.

pkg_check_modules(ADWAITA REQUIRED IMPORTED_TARGET libadwaita-1>=1.10)

add_library(rngtk_adwaita STATIC AdwaitaPackage.cpp)
add_library(rngtk::adwaita ALIAS rngtk_adwaita)
target_include_directories(rngtk_adwaita PUBLIC include)
target_link_libraries(rngtk_adwaita
  PUBLIC rngtk::host
  PRIVATE PkgConfig::ADWAITA)
# As the host's: libadwaita's API up to the version it requires, and none it
# deprecates.
target_compile_definitions(rngtk_adwaita
  PRIVATE
    ${RNGTK_LIBRARY_VERSION_DEFINITIONS}
    ADW_VERSION_MIN_REQUIRED=ADW_VERSION_1_10
    ADW_VERSION_MAX_ALLOWED=ADW_VERSION_1_10)
target_compile_options(rngtk_adwaita PRIVATE -Wall -Werror)

# Runs apps with this package: the playground and the tests, until apps link
# their own packages.
add_executable(rngtk-adwaita-host HostMain.cpp)
target_link_libraries(rngtk-adwaita-host PRIVATE rngtk::adwaita)
target_compile_options(rngtk-adwaita-host PRIVATE -Wall -Werror)
# Next to rngtk-host.
set_target_properties(rngtk-adwaita-host
  PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${PROJECT_BINARY_DIR}")
