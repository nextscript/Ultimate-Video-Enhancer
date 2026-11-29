# UVEScaly – WebScaly's enhancement pipeline for UVE Player. Standalone build, needs only PluginApi.h from the player:
#   cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt> -DUVE_PLAYER_DIR=<Player>
# The package needs shaders/ and licenses/ next to the module (copied into the build folder after linking).
# Optional headless check (Windows): -DUVESCALY_TOOLS=ON -DUVESCALY_MPV_DIR=<Player>/deps/mpv
cmake_minimum_required(VERSION 3.25)
project(UVEScaly VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
if(MSVC)
    add_compile_options(/utf-8 /W4 /permissive- /Zc:__cplusplus /wd4251)
    add_compile_definitions(NOMINMAX UNICODE _UNICODE WIN32_LEAN_AND_MEAN)
endif()

set(UVE_PLAYER_DIR "M:/LAPS/UVE Player" CACHE PATH "Source folder of UVE Player")
option(UVESCALY_TOOLS "Build the headless check (needs libmpv)" OFF)
set(UVESCALY_MPV_DIR "" CACHE PATH "libmpv dev folder (include/, mpv.lib) for the check")

find_package(Qt6 6.5 REQUIRED COMPONENTS Core Gui Qml)
qt_standard_project_setup(REQUIRES 6.5)

add_library(uvescaly MODULE UveScalyPlugin.cpp UveScalyPlugin.h ScalyShaders.cpp ScalyShaders.h manifest.json)
qt_add_resources(uvescaly "uvescaly_qml" PREFIX "/uvescaly" FILES ScalyPanel.qml)
target_include_directories(uvescaly PRIVATE "${UVE_PLAYER_DIR}/src/plugins")
target_link_libraries(uvescaly PRIVATE Qt6::Core Qt6::Gui Qt6::Qml ${CMAKE_DL_LIBS})
add_custom_command(TARGET uvescaly POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/shaders" "$<TARGET_FILE_DIR:uvescaly>/shaders"
    COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/licenses" "$<TARGET_FILE_DIR:uvescaly>/licenses")

if(UVESCALY_TOOLS)
    find_package(Qt6 REQUIRED COMPONENTS OpenGL Quick)
    qt_add_executable(scaly_check tools/scaly_check.cpp)
    target_include_directories(scaly_check PRIVATE "${UVE_PLAYER_DIR}/src/plugins" "${UVESCALY_MPV_DIR}/include")
    target_link_libraries(scaly_check PRIVATE Qt6::Gui Qt6::OpenGL Qt6::Qml Qt6::Quick "${UVESCALY_MPV_DIR}/mpv.lib")
    set_target_properties(scaly_check PROPERTIES WIN32_EXECUTABLE OFF)
endif()
