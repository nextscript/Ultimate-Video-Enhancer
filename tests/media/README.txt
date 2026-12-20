Testmedien: selbst erzeugte Testmuster (FFmpeg lavfi testsrc/sine), frei verwendbar.
denoise-noise-cut.mp4: 240x136, 30 fps, 4 s, Rauschen auf Grauflaechen mit harter Kante, Szenenschnitt bei 2 s (FFmpeg color/noise), ebenfalls selbst erzeugt.
denoise-light-noise.mp4, denoise-low-contrast-motion.mp4: 240x136, 30 fps, 2 s, leichtes Rauschen bzw. bewegter Balken mit 12 Stufen Kontrast (FFmpeg color/noise/overlay), ebenfalls selbst erzeugt.
test-fragmented.mp4: 160x90, 25 fps, 30 s, 30 Stuecke (moof/mdat) ohne Index (FFmpeg testsrc/sine, frag_keyframe+empty_moov+skip_trailer), ebenfalls selbst erzeugt.
