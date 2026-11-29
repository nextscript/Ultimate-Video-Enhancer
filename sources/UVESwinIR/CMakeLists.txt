# UVESwinIR – SwinIR still-picture enhancement for UVE Player. Standalone build, needs only PluginApi.h from the player
# and the vendored ONNX Runtime C API header (the runtime itself is loaded at run time from the plugin folder):
#   cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt> -DUVE_PLAYER_DIR=<Player>
# Package contents next to the module: shaders/ (real-time students, tools/realtime), models/swinir-light-x2.onnx
# (tools/export_onnx.py; the two real-world models are downloaded on first use in parts < 25 MB), licenses/, and on Windows
# onnxruntime.dll, onnxruntime_providers_shared.dll, DirectML.dll (NuGet Microsoft.ML.OnnxRuntime.DirectML 1.24.4,
# Microsoft.AI.DirectML 1.15.4). UVESWINIR_RUNTIME_DIR / UVESWINIR_MODELS_DIR copy them into the build folder.
cmake_minimum_required(VERSION 3.25)
project(UVESwinIR VERSION 1.1.1 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
if(MSVC)
    add_compile_options(/utf-8 /W4 /permissive- /Zc:__cplusplus /wd4251)
    add_compile_definitions(NOMINMAX UNICODE _UNICODE WIN32_LEAN_AND_MEAN)
endif()

set(UVE_PLAYER_DIR "M:/LAPS/UVE Player" CACHE PATH "Source folder of UVE Player")
set(UVESWINIR_RUNTIME_DIR "" CACHE PATH "Folder with the ONNX Runtime/DirectML libraries to copy next to the module")
set(UVESWINIR_MODELS_DIR "" CACHE PATH "Folder with the exported .onnx models to copy into models/")
option(UVESWINIR_TOOLS "Build the headless check" OFF)

find_package(Qt6 6.5 REQUIRED COMPONENTS Core Gui Qml Network)
qt_standard_project_setup(REQUIRES 6.5)

add_library(uveswinir_engine STATIC SwinIREngine.cpp SwinIREngine.h)
target_include_directories(uveswinir_engine PUBLIC ${CMAKE_CURRENT_SOURCE_DIR} ${CMAKE_CURRENT_SOURCE_DIR}/third_party/onnxruntime)
target_link_libraries(uveswinir_engine PUBLIC Qt6::Core Qt6::Gui ${CMAKE_DL_LIBS})
set_target_properties(uveswinir_engine PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(uveswinir MODULE UveSwinIRPlugin.cpp UveSwinIRPlugin.h manifest.json)
qt_add_resources(uveswinir "uveswinir_qml" PREFIX "/uveswinir" FILES SwinIRPanel.qml SwinIRResult.qml)
target_include_directories(uveswinir PRIVATE "${UVE_PLAYER_DIR}/src/plugins")
target_link_libraries(uveswinir PRIVATE uveswinir_engine Qt6::Core Qt6::Gui Qt6::Qml Qt6::Network ${CMAKE_DL_LIBS})
add_custom_command(TARGET uveswinir POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/licenses" "$<TARGET_FILE_DIR:uveswinir>/licenses"
    COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/shaders" "$<TARGET_FILE_DIR:uveswinir>/shaders")
if(UVESWINIR_RUNTIME_DIR)
    add_custom_command(TARGET uveswinir POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_directory "${UVESWINIR_RUNTIME_DIR}" "$<TARGET_FILE_DIR:uveswinir>")
endif()
if(UVESWINIR_MODELS_DIR)
    add_custom_command(TARGET uveswinir POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_directory "${UVESWINIR_MODELS_DIR}" "$<TARGET_FILE_DIR:uveswinir>/models")
endif()

if(UVESWINIR_TOOLS)
    find_package(Qt6 REQUIRED COMPONENTS Quick)
    qt_add_executable(swinir_check tools/swinir_check.cpp)
    target_include_directories(swinir_check PRIVATE "${UVE_PLAYER_DIR}/src/plugins")
    target_link_libraries(swinir_check PRIVATE Qt6::Gui Qt6::Qml Qt6::Quick)
    set_target_properties(swinir_check PROPERTIES WIN32_EXECUTABLE OFF)
endif()
