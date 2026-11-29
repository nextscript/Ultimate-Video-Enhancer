import QtQuick
import QtQuick.Controls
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

    ColumnLayout {
        id: content
        anchors.fill: parent
        anchors.margins: 12
        spacing: 10

        RowLayout {
            Layout.fillWidth: true
            Label {
                text: root.t("BM3D-Entrauschen", "BM3D denoising")
                font.bold: true; color: root.textColor; Layout.fillWidth: true; wrapMode: Text.Wrap
            }
            Switch {
                objectName: "uvebm3dEnabled"
                checked: !!controller && controller.enabled
                onToggled: controller.enabled = checked
            }
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            text: root.t("Sucht ähnliche 8×8-Blöcke, filtert jede Gruppe gemeinsam im 3D-Frequenzraum und setzt das Bild wieder zusammen. "
                         + "Stärke = Rauschpegel σ in 8-Bit-Stufen: so niedrig wie möglich wählen, zu hohe Werte glätten Details.",
                         "Finds similar 8×8 blocks, filters each group together in the 3D frequency domain and puts the picture back together. "
                         + "Strength = noise level σ in 8-bit levels: keep it as low as possible, too high values smooth details.")
        }

        GridLayout {
            Layout.fillWidth: true
            columns: 3
            columnSpacing: 8
            rowSpacing: 6
            enabled: !!controller && controller.enabled

            Label { text: root.t("Stärke (σ)", "Strength (σ)"); color: root.textColor }
            Slider {
                id: strength
                Layout.fillWidth: true
                from: 1; to: 50; stepSize: 1
                value: controller ? controller.strength : 8
                onMoved: controller.strength = Math.round(value)
            }
            Label { text: Math.round(strength.value); color: root.textColor; Layout.minimumWidth: 24 }

            Label { text: root.t("Farbe", "Colour"); color: root.textColor }
            RowLayout {
                Layout.fillWidth: true
                CheckBox {
                    checked: !!controller && controller.chroma
                    onToggled: controller.chroma = checked
                }
                Slider {
                    id: chroma
                    Layout.fillWidth: true
                    enabled: !!controller && controller.chroma
                    from: 1; to: 50; stepSize: 1
                    value: controller ? controller.chromaStrength : 5
                    onMoved: controller.chromaStrength = Math.round(value)
                }
            }
            Label { text: Math.round(chroma.value); color: root.textColor; Layout.minimumWidth: 24 }

            Label { text: root.t("Qualität", "Quality"); color: root.textColor }
            ComboBox {
                Layout.fillWidth: true
                Layout.columnSpan: 2
                model: [root.t("Schnell (1 Stufe)", "Fast (1 step)"),
                        root.t("Ausgewogen (2 Stufen)", "Balanced (2 steps)"),
                        root.t("Hoch (2 Stufen, 16 Blöcke)", "High (2 steps, 16 blocks)")]
                currentIndex: controller ? controller.quality : 1
                onActivated: function(index) { controller.quality = index }
            }
        }

        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            font.pixelSize: 11
            text: root.t("GPU-Last: „Schnell“ reicht für 1080p mit 60 fps, „Ausgewogen“ für 1080p mit 30 fps, „Hoch“ für 720p. "
                         + "Ruckelt die Wiedergabe, eine Stufe niedriger wählen oder „Farbe“ abschalten.",
                         "GPU load: \"Fast\" handles 1080p at 60 fps, \"Balanced\" 1080p at 30 fps, \"High\" 720p. "
                         + "If playback stutters, choose a lower level or switch off \"Colour\".")
        }

        RowLayout {
            Layout.fillWidth: true
            Button {
                text: root.t("Standardwerte", "Defaults")
                onClicked: controller.resetDefaults()
            }
            Item { Layout.fillWidth: true }
        }

        Label {
            visible: !!controller && controller.status !== ""
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: controller && controller.error ? "#ff6b6b" : root.textColor
            text: controller ? controller.status : ""
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            font.pixelSize: 11
            text: root.t("Verfahren nach K. Dabov, A. Foi, V. Katkovnik, K. Egiazarian: „Image Denoising by Sparse 3-D Transform-Domain "
                         + "Collaborative Filtering“, IEEE TIP 2007. Eigene GPU-Umsetzung. Tastenkürzel: Strg+Alt+B.",
                         "Method by K. Dabov, A. Foi, V. Katkovnik, K. Egiazarian: \"Image Denoising by Sparse 3-D Transform-Domain "
                         + "Collaborative Filtering\", IEEE TIP 2007. Own GPU implementation. Shortcut: Ctrl+Alt+B.")
        }
    }
}
