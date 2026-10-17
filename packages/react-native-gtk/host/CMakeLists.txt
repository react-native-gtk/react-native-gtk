cmake_minimum_required(VERSION 3.20)

project(react_native_gtk_host LANGUAGES CXX)

# React Native's C++ core requires C++20.
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(PkgConfig REQUIRED)
pkg_check_modules(GTK4 REQUIRED IMPORTED_TARGET gtk4>=4.14)

add_executable(rngtk-host src/main.cpp)
target_link_libraries(rngtk-host PRIVATE PkgConfig::GTK4)
