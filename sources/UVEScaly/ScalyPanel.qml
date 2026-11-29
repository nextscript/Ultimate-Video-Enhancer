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
    readonly property bool on: !!controller && controller.enabled

    component SliderRow: RowLayout {
        id: row
        property string label
        property string prop
        property real from: 0
        property real to: 1
        property real value: controller ? controller[prop] : 0
        Layout.fillWidth: true
        enabled: root.on
        Label { text: row.label; color: root.textColor; Layout.preferredWidth: 110; elide: Text.ElideRight }
        Slider {
            id: s
            Layout.fillWidth: true
            from: row.from; to: row.to; stepSize: 0.01
            value: row.value
            onMoved: controller[row.prop] = value
        }
        Label { text: Math.round(s.value * 100); color: root.textColor; Layout.preferredWidth: 30; horizontalAlignment: Text.AlignRight }
    }

    ColumnLayout {
        id: content
        anchors.fill: parent
        anchors.margins: 12
        spacing: 8

        RowLayout {
            Layout.fillWidth: true
            Label {
                text: root.t("UVEScaly – Bildverbesserung", "UVEScaly – picture enhancement")
                font.bold: true; color: root.textColor; Layout.fillWidth: true; wrapMode: Text.Wrap
            }
            Switch {
                objectName: "uvescalyEnabled"
                checked: root.on
                onToggled: controller.enabled = checked
            }
        }
        Label {
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            color: root.mutedColor
            text: root.t("Entrauschen → Verfahren → Schärfen und Farbe, alles auf der GPU. Anime4K und FSRCNNX arbeiten nur, "
                         + "wenn das Video vergrößert angezeigt wird (z. B. 720p im Vollbild auf 1440p).",
                         "Denoise → engine → sharpen and colour, all on the GPU. Anime4K and FSRCNNX only work when the "
                         + "video is shown enlarged (e.g. 720p in fullscreen on 1440p).")
        }

        Label { text: root.t("Bildprofile", "Presets"); color: root.textColor; font.bold: true }
        Flow {
            Layout.fillWidth: true
            spacing: 6
            enabled: root.on
            Repeater {
                model: controller ? controller.presets : []
                Button { text: modelData.name; onClicked: controller.applyPreset(modelData.id) }
            }
        }

        GridLayout {
            Layout.fillWidth: true
            columns: 2
            columnSpacing: 8
            rowSpacing: 6
            enabled: root.on
            Label { text: root.t("Verfahren", "Engine"); color: root.textColor; Layout.preferredWidth: 110 }
            ComboBox {
                objectName: "uvescalyEngine"
                Layout.fillWidth: true
                model: [root.t("Räumliche Details", "Spatial Detail"), root.t("Anime4K (Zeichentrick)", "Anime4K (animation)"),
                        root.t("FSRCNNX (Realfilm)", "FSRCNNX (live action)")]
                currentIndex: controller ? controller.engine : 0
                onActivated: function(index) { controller.engine = index }
            }
            Label { text: root.t("Qualität", "Quality"); color: root.textColor }
            ComboBox {
                Layout.fillWidth: true
                enabled: !!controller && controller.engine === 1
                model: [root.t("Schnell", "Fast"), root.t("Ausgewogen", "Balanced"), root.t("Hoch", "High")]
                currentIndex: controller ? controller.quality : 1
                onActivated: function(index) { controller.quality = index }
            }
        }

        SliderRow { label: root.t("Schärfen", "Sharpen"); prop: "strength" }
        SliderRow { label: root.t("Entrauschen", "Denoise"); prop: "denoise" }
        SliderRow { label: root.t("Debanding", "Deband"); prop: "deband" }
        SliderRow { label: root.t("Lebendigkeit", "Vibrance"); prop: "vibrance"; from: -1 }
        SliderRow { label: root.t("Kontrast", "Contrast"); prop: "contrast"; from: -1 }
        SliderRow { label: root.t("Helligkeit", "Brightness"); prop: "brightness"; from: -1 }

        RowLayout {
            Layout.fillWidth: true
            enabled: root.on
            CheckBox {
                text: root.t("Vergleich (links Original)", "Comparison (original on the left)")
                checked: !!controller && controller.comparison
                onToggled: controller.comparison = checked
            }
        }
        SliderRow { label: root.t("Trennlinie", "Divider"); prop: "split"; visible: !!controller && controller.comparison }

        GridLayout {
            Layout.fillWidth: true
            columns: 2
            columnSpacing: 8
            enabled: root.on
            Label { text: root.t("Aussetzen ab", "Skip from"); color: root.textColor; Layout.preferredWidth: 110 }
            ComboBox {
                Layout.fillWidth: true
                readonly property var values: [0, 720, 1080, 1440]
                model: [root.t("Nie", "Never"), "720p", "1080p", "1440p"]
                currentIndex: Math.max(0, values.indexOf(controller ? controller.skipAbove : 0))
                onActivated: function(index) { controller.skipAbove = values[index] }
            }
        }
        CheckBox {
            enabled: root.on
            text: root.t("Adaptiv: bei verworfenen Bildern automatisch leichter rechnen", "Adaptive: lighter processing when frames are dropped")
            checked: !!controller && controller.adaptive
            onToggled: controller.adaptive = checked
        }

        RowLayout {
            Layout.fillWidth: true
            Button { text: root.t("Standardwerte", "Defaults"); onClicked: controller.resetDefaults() }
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
            text: root.t("Port von WebScaly (MIT). Anime4K © bloc97 (MIT), FSRCNNX © igv (LGPL-3.0) – Lizenzen im Ordner licenses. "
                         + "Tasten: Strg+Alt+E an/aus, Strg+Alt+V Vergleich, Strg+Alt+N Verfahren.",
                         "Port of WebScaly (MIT). Anime4K © bloc97 (MIT), FSRCNNX © igv (LGPL-3.0) – licences in the licenses folder. "
                         + "Keys: Ctrl+Alt+E on/off, Ctrl+Alt+V comparison, Ctrl+Alt+N engine.")
        }
    }
}
