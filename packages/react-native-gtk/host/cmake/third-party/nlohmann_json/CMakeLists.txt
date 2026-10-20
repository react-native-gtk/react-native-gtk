# nlohmann/json's headers, which ReactCxxPlatform's dev support includes,
# from the release Dependencies.cmake downloads.

cmake_minimum_required(VERSION 3.25)
project(nlohmann_json LANGUAGES CXX)

add_library(nlohmann_json INTERFACE)
target_include_directories(nlohmann_json INTERFACE include)
