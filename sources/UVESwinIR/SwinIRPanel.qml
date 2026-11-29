import QtQuick
import QtQuick.Controls
import QtQuick.Dialogs
import QtQuick.Layouts

Item {
    id: root
    property var controller
    property var theme
    implicitHeight: content.implicitHeight + 24

    readonly property bool de: !controller || controller.language.indexOf("de") === 0
    function t(deText, enText) { return root.de ? deText : enText }
    readonly property color textColor: theme ? theme.text : "white"
    readonly property color mutedColor: theme ? theme.muted : "#999"

    FolderDialog {
        id: folderDialog
        title: root.t("Speicherordner wählen", "Choose the save folder")
        onAccepted: controller.setSaveDirUrl(selectedFolder)
    }

    ColumnLayout {
        id: content
        anchors.fill: parent
        anchors.margins: 12
        spacing: 10

        RowLayout {
            Layout.fillWidth: true
            Label {
                text: root.t("Echtzeit im Video", "Real time in the video")
                font.bold: true; color: root.textColor; Layout.fillWidth: true; wrapMode: Text.Wrap
            }
            Switch {
                objectName: "uveswinirRealtime"
                checked: !!controller && controller.realtime
                onToggled: controller.realtime = checked
            }
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            text: root.t("Ein kleines neuronales Netz, das darauf trainiert wurde, SwinIR nachzuahmen, läuft als GPU-Shader auf jedem Bild: "
                         + "doppelte Auflösung der Helligkeit, schärfere Kanten, weniger Kompressionsartefakte. Es erreicht nicht ganz die Qualität "
                         + "des vollen SwinIR (Standbild unten), ist dafür aber etwa 1000-mal schneller.",
                         "A small neural network trained to imitate SwinIR runs as a GPU shader on every frame: double luma resolution, "
                         + "sharper edges, fewer compression artefacts. It does not quite reach the full SwinIR (still picture below), "
                         + "but it is about 1000 times faster.")
        }
        GridLayout {
            Layout.fillWidth: true
            columns: 2
            columnSpacing: 8
            enabled: !!controller && controller.realtime
            Label { text: root.t("Stufe", "Level"); color: root.textColor }
            ComboBox {
                Layout.fillWidth: true
                model: [root.t("Schnell (8 Kanäle, 4K: ca. 3 ms)", "Fast (8 channels, 4K: about 3 ms)"),
                        root.t("Qualität (16 Kanäle, 4K: ca. 9 ms)", "Quality (16 channels, 4K: about 9 ms)")]
                currentIndex: controller ? controller.realtimeQuality : 0
                onActivated: function(index) { controller.realtimeQuality = index }
            }
        }
        CheckBox {
            enabled: !!controller && controller.realtime
            text: root.t("Auch ohne Vergrößerung (z. B. 1080p-Video auf 1080p-Bildschirm)", "Also without enlarging (e.g. 1080p video on a 1080p screen)")
            checked: !!controller && controller.realtimeAlways
            onToggled: controller.realtimeAlways = checked
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: controller && controller.realtimeError ? "#ff6b6b" : root.textColor
            text: controller ? controller.realtimeStatus : ""
        }

        Rectangle { Layout.fillWidth: true; height: 1; color: root.mutedColor; opacity: 0.4 }

        Label {
            text: root.t("Standbild mit vollem SwinIR", "Still picture with the full SwinIR")
            font.bold: true; color: root.textColor; Layout.fillWidth: true; wrapMode: Text.Wrap
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            text: root.t("SwinIR ist ein Transformer-Netz zur Bildrestaurierung: es vergrößert das Bild und entfernt dabei Rauschen, "
                         + "Kompressionsartefakte und Unschärfe. Es ist für Echtzeit-Video zu rechenintensiv, deshalb verbessert das Plugin "
                         + "das aktuelle Videobild (Strg+Alt+I) oder eine Bilddatei im Hintergrund – die Wiedergabe wird dafür angehalten.",
                         "SwinIR is a transformer network for image restoration: it enlarges the picture and removes noise, compression "
                         + "artefacts and blur. It is too heavy for real-time video, so the plugin enhances the current video frame "
                         + "(Ctrl+Alt+I) or a picture file in the background – playback is paused for it.")
            + root.t(" Echtzeit an/aus: Strg+Alt+R.", " Real time on/off: Ctrl+Alt+R.")
        }

        GridLayout {
            Layout.fillWidth: true
            columns: 2
            columnSpacing: 8
            rowSpacing: 6
            Label { text: root.t("Modell", "Model"); color: root.textColor }
            ComboBox {
                objectName: "uveswinirModel"
                Layout.fillWidth: true
                model: controller ? controller.modelNames() : []
                currentIndex: controller ? controller.model : 0
                onActivated: function(index) { controller.model = index }
            }
            Item { width: 1; height: 1; visible: !!controller && !controller.modelInstalled }
            RowLayout {
                Layout.fillWidth: true
                visible: !!controller && !controller.modelInstalled
                Label {
                    Layout.fillWidth: true
                    wrapMode: Text.Wrap
                    color: root.mutedColor
                    text: root.t("Dieses Modell wird beim ersten Gebrauch heruntergeladen (%1).",
                                 "This model is downloaded on first use (%1).").arg(controller ? controller.modelDownloadSize : "")
                }
                Button {
                    text: root.t("Jetzt laden", "Download now")
                    enabled: !!controller && !controller.busy
                    onClicked: controller.downloadModel()
                }
            }
            Label { text: root.t("Speicherort", "Save to"); color: root.textColor }
            RowLayout {
                Layout.fillWidth: true
                Label {
                    Layout.fillWidth: true
                    text: controller ? controller.saveDir : ""
                    color: root.textColor
                    elide: Text.ElideMiddle
                }
                Button { text: root.t("Ändern …", "Change …"); onClicked: folderDialog.open() }
            }
        }
        CheckBox {
            text: root.t("Grafikkarte verwenden (DirectML, viel schneller als der Prozessor)", "Use the graphics card (DirectML, much faster than the CPU)")
            checked: !!controller && controller.useGpu
            onToggled: controller.useGpu = checked
        }
        CheckBox {
            text: root.t("Wiedergabe beim Verbessern eines Videobilds anhalten", "Pause playback when enhancing a video frame")
            checked: !!controller && controller.autoPause
            onToggled: controller.autoPause = checked
        }
        RowLayout {
            Layout.fillWidth: true
            Button {
                text: root.t("Aktuelles Videobild verbessern", "Enhance the current video frame")
                enabled: !!controller && !controller.busy
                onClicked: controller.enhanceFrame()
            }
            Button {
                text: root.t("Fenster öffnen", "Open window")
                onClicked: controller.showWindow(false)
            }
        }
        ProgressBar {
            Layout.fillWidth: true
            visible: !!controller && controller.busy
            from: 0; to: 1
            value: controller ? controller.progress : 0
        }
        Label {
            visible: !!controller && controller.status !== ""
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: controller && controller.error ? "#ff6b6b" : root.textColor
            text: controller ? (controller.busy ? controller.progressText : controller.status) : ""
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            font.pixelSize: 11
            text: root.t("Richtwerte (RTX 5060 Ti): 360p-Bild mit Real-World etwa 5 s, mit Klassisch leicht etwa 2 s; 720p-Bild etwa 15 s bzw. 4 s. "
                         + "Ohne Grafikkarte etwa 15-mal langsamer. SwinIR © Jingyun Liang et al. (Apache-2.0), ONNX Runtime © Microsoft (MIT).",
                         "Typical times (RTX 5060 Ti): 360p picture about 5 s with real-world, about 2 s with classic lightweight; 720p about 15 s or 4 s. "
                         + "About 15 times slower without the graphics card. SwinIR © Jingyun Liang et al. (Apache-2.0), ONNX Runtime © Microsoft (MIT).")
        }
    }
}
