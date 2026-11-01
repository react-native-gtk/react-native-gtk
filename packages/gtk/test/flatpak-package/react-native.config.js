/**
 * A native package with a library the GNOME runtime lacks, built as a Flatpak
 * module, as test-new-app.mts proves in release and development builds.
 */

'use strict';

module.exports = {
  dependency: {
    platforms: {
      gtk: {
        cmakeTarget: 'flatpak_package',
        packageHeader: 'flatpak-package/FlatpakPackage.h',
        packageFactory: 'flatpak_package::createPackage',
        flatpak: {
          modules: [
            {
              name: 'answer',
              buildsystem: 'simple',
              sources: [
                {
                  type: 'inline',
                  'dest-filename': 'answer.c',
                  contents: 'int answer(void) { return 42; }\n',
                },
                {
                  type: 'inline',
                  'dest-filename': 'answer.pc',
                  contents:
                    'Name: answer\nDescription: Test library\nVersion: 1\nLibs: -L/app/lib -lanswer\n',
                },
              ],
              'build-commands': [
                'cc -shared -fPIC answer.c -o libanswer.so',
                'install -D libanswer.so /app/lib/libanswer.so',
                'install -D -m644 answer.pc /app/lib/pkgconfig/answer.pc',
              ],
            },
          ],
          finishArgs: ['--socket=pulseaudio'],
        },
      },
    },
  },
};
