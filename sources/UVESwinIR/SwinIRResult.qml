import QtQuick
import QtQuick.Controls
import QtQuick.Dialogs
import QtQuick.Layouts

// Result window: progress while SwinIR works, then before/after comparison (drag the divider), fit or 1:1 view,
// save, copy and open folder. modal.data.pickFile: opens the file dialog right away.
Item {
    id: root
    property var controller
    property var theme
    property var modal
    implicitHeight: 620

    readonly property bool de: !controller || controller.language.indexOf("de") === 0
    function t(deText, enText) { return root.de ? deText : enText }
    readonly property color textColor: theme ? theme.text : "white"
    readonly property color mutedColor: theme ? theme.muted : "#999"
    property real split: 0.5
    property bool actual: false   // 1:1 pixels instead of fit

    FileDialog {
        id: fileDialog
        title: root.t("Bild mit SwinIR verbessern", "Enhance a picture with SwinIR")
        nameFilters: [root.t("Bilder", "Pictures") + " (*.png *.jpg *.jpeg *.bmp *.webp *.tif *.tiff)"]
        onAccepted: controller.enhanceFile(selectedFile)
    }
    Component.onCompleted: if (modal && modal.data && modal.data.pickFile) fileDialog.open()

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 8

        RowLayout {
            Layout.fillWidth: true
            Label {
                Layout.fillWidth: true
                text: controller ? controller.resultInfo : ""
                color: root.textColor
                elide: Text.ElideRight
            }
            Button {
                text: root.actual ? root.t("Einpassen", "Fit") : "1:1"
                enabled: !!controller && controller.resultUrl !== ""
                onClicked: root.actual = !root.actual
            }
        }

        // Comparison view
        Rectangle {
            id: view
            Layout.fillWidth: true
            Layout.fillHeight: true
            color: "#101010"
            clip: true

            Flickable {
                id: flick
                anchors.fill: parent
                interactive: root.actual
                contentWidth: canvas.width
                contentHeight: canvas.height

                Item {
                    id: canvas
                    readonly property real rw: controller && controller.resultWidth > 0 ? controller.resultWidth : 16
                    readonly property real rh: controller && controller.resultHeight > 0 ? controller.resultHeight : 9
                    readonly property real fit: Math.min(view.width / rw, view.height / rh)
                    width: root.actual ? rw : Math.max(view.width, rw * fit)
                    height: root.actual ? rh : Math.max(view.height, rh * fit)

                    Item {
                        id: frame
                        width: root.actual ? canvas.rw : canvas.rw * canvas.fit
                        height: root.actual ? canvas.rh : canvas.rh * canvas.fit
                        anchors.centerIn: parent

                        Image {   // after (SwinIR)
                            anchors.fill: parent
                            source: controller ? controller.resultUrl : ""
                            cache: false
                            smooth: true
                            fillMode: Image.Stretch
                        }
                        Item {    // before (input, bilinear), left of the divider
                            width: parent.width * root.split
                            height: parent.height
                            clip: true
                            visible: !!controller && controller.resultUrl !== ""
                            Image {
                                width: frame.width
                                height: frame.height
                                source: controller ? controller.inputUrl : ""
                                cache: false
                                smooth: true
                            }
                        }
                        Image {   // input alone while working
                            anchors.fill: parent
                            visible: !!controller && controller.resultUrl === ""
                            source: controller ? controller.inputUrl : ""
                            cache: false
                            opacity: 0.5
                        }
                        Rectangle {
                            visible: !!controller && controller.resultUrl !== ""
                            x: parent.width * root.split - 1
                            width: 2
                            height: parent.height
                            color: "white"
                        }
                        Label {
                            visible: !!controller && controller.resultUrl !== ""
                            x: 8; y: 8
                            text: root.t("Vorher", "Before")
                            color: "white"; style: Text.Outline; styleColor: "black"
                        }
                        Label {
                            visible: !!controller && controller.resultUrl !== ""
                            anchors.right: parent.right; anchors.rightMargin: 8; y: 8
                            text: "SwinIR"
                            color: "white"; style: Text.Outline; styleColor: "black"
                        }
                        MouseArea {
                            anchors.fill: parent
                            enabled: !!controller && controller.resultUrl !== ""
                            acceptedButtons: Qt.LeftButton
                            preventStealing: true
                            onPressed: function(m) { root.split = Math.max(0, Math.min(1, m.x / width)) }
                            onPositionChanged: function(m) { if (pressed) root.split = Math.max(0, Math.min(1, m.x / width)) }
                        }
                    }
                }
            }

            ColumnLayout {
                anchors.centerIn: parent
                visible: !!controller && controller.busy
                width: Math.min(parent.width - 40, 420)
                Label {
                    Layout.fillWidth: true
                    horizontalAlignment: Text.AlignHCenter
                    text: controller ? controller.progressText : ""
                    color: "white"; style: Text.Outline; styleColor: "black"
                }
                ProgressBar {
                    Layout.fillWidth: true
                    from: 0; to: 1
                    value: controller ? controller.progress : 0
                }
            }
            Label {
                anchors.centerIn: parent
                width: parent.width - 40
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.Wrap
                visible: !!controller && !controller.busy && controller.inputUrl === ""
                color: root.mutedColor
                text: root.t("Noch kein Bild. Strg+Alt+I verbessert das aktuelle Videobild, oder „Bilddatei …“ wählen.",
                             "No picture yet. Ctrl+Alt+I enhances the current video frame, or choose \"Picture file …\".")
            }
        }

        Label {
            Layout.fillWidth: true
            visible: !!controller && (controller.error || controller.savedPath !== "")
            wrapMode: Text.Wrap
            color: controller && controller.error ? "#ff6b6b" : root.mutedColor
            text: controller ? (controller.error ? controller.status : root.t("Gespeichert: ", "Saved: ") + controller.savedPath) : ""
        }

        RowLayout {
            Layout.fillWidth: true
            Button {
                text: root.t("Abbrechen", "Cancel")
                visible: !!controller && controller.busy
                onClicked: controller.cancel()
            }
            Button {
                text: root.t("Videobild", "Video frame")
                enabled: !!controller && !controller.busy
                onClicked: controller.enhanceFrame()
            }
            Button {
                text: root.t("Bilddatei …", "Picture file …")
                enabled: !!controller && !controller.busy
                onClicked: fileDialog.open()
            }
            Item { Layout.fillWidth: true }
            Button {
                text: root.t("Speichern", "Save")
                enabled: !!controller && !controller.busy && controller.resultUrl !== ""
                onClicked: controller.saveResult()
            }
            Button {
                text: root.t("Kopieren", "Copy")
                enabled: !!controller && !controller.busy && controller.resultUrl !== ""
                onClicked: controller.copyResult()
            }
            Button {
                text: root.t("Ordner", "Folder")
                onClicked: controller.openFolder()
            }
        }
    }
}
