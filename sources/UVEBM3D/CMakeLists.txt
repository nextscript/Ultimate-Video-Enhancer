# UVEBM3D – BM3D denoising plugin for UVE Player. Standalone build, needs only PluginApi.h from the player:
#   cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt> -DUVE_PLAYER_DIR=<Player>
# The plugin does not link libmpv: it hands a generated mpv user shader to the player (setShaderStage).
# Optional headless render check (Windows): -DUVEBM3D_TOOLS=ON -DUVEBM3D_MPV_DIR=<Player>/deps/mpv
cmake_minimum_required(VERSION 3.25)
project(UVEBM3D VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
if(MSVC)
    add_compile_options(/utf-8 /W4 /permissive- /Zc:__cplusplus /wd4251)
    add_compile_definitions(NOMINMAX UNICODE _UNICODE)
endif()

set(UVE_PLAYER_DIR "M:/LAPS/UVE Player" CACHE PATH "Source folder of UVE Player")
option(UVEBM3D_TOOLS "Build the headless render check (needs libmpv)" OFF)
set(UVEBM3D_MPV_DIR "" CACHE PATH "libmpv dev folder (include/, mpv.lib) for the render check")

find_package(Qt6 6.5 REQUIRED COMPONENTS Core Gui Qml)
qt_standard_project_setup(REQUIRES 6.5)

add_library(uvebm3d_shader STATIC Bm3dShader.cpp Bm3dShader.h)
target_include_directories(uvebm3d_shader PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(uvebm3d_shader PUBLIC Qt6::Core)
set_target_properties(uvebm3d_shader PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(uvebm3d MODULE UveBm3dPlugin.cpp UveBm3dPlugin.h manifest.json)
qt_add_resources(uvebm3d "uvebm3d_qml" PREFIX "/uvebm3d" FILES Bm3dPanel.qml)
target_include_directories(uvebm3d PRIVATE "${UVE_PLAYER_DIR}/src/plugins")
target_link_libraries(uvebm3d PRIVATE uvebm3d_shader Qt6::Core Qt6::Gui Qt6::Qml)

if(UVEBM3D_TOOLS)
    find_package(Qt6 REQUIRED COMPONENTS OpenGL)
    qt_add_executable(bm3d_render tools/bm3d_render.cpp)
    target_include_directories(bm3d_render PRIVATE "${UVEBM3D_MPV_DIR}/include")
    target_link_libraries(bm3d_render PRIVATE uvebm3d_shader Qt6::Gui Qt6::OpenGL "${UVEBM3D_MPV_DIR}/mpv.lib")
    set_target_properties(bm3d_render PROPERTIES WIN32_EXECUTABLE OFF)

    find_package(Qt6 REQUIRED COMPONENTS Quick)
    qt_add_executable(plugin_check tools/plugin_check.cpp)
    target_include_directories(plugin_check PRIVATE "${UVE_PLAYER_DIR}/src/plugins")
    target_link_libraries(plugin_check PRIVATE Qt6::Gui Qt6::Qml Qt6::Quick)
    set_target_properties(plugin_check PROPERTIES WIN32_EXECUTABLE OFF)
endif()
