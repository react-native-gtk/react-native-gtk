/**
 * What apps link of this package, through `react-native autolink-gtk`.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'rngtk::video',
        packageHeader: 'rngtk-video/VideoPackage.h',
        packageFactory: 'rngtk::video::createPackage',
        // GNOME's runtime has GStreamer and its GTK 4 sink. The sound goes
        // to the desktop's sound server.
        flatpak: {
          finishArgs: ['--socket=pulseaudio'],
        },
      },
    },
  },
};
