# Boost's headers, which folly and React Native include, from the release
# Dependencies.cmake downloads into boost_1_83_0.

cmake_minimum_required(VERSION 3.25)
project(boost LANGUAGES CXX)

add_library(boost INTERFACE)
target_include_directories(boost INTERFACE boost_1_83_0)
