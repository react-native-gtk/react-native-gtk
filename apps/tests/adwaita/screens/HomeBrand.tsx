import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useEffect} from 'react';
import {Appearance, Pressable, StyleSheet, Text, View} from 'react-native';

import {albums} from '../albums';
import {Cover} from '../home/Cover';

const featured = albums[7];
const playing = albums[2];

// The music app the website's home page shows in a design of a company's
// own, Encore, on the same albums as the GNOME one (routes-home), at scale
// 2: views of its own under a header bar of its own, which keeps the
// window's close button, in the dark style it always has. The content goes on
// under the header bar, which shows Encore's name at its start, a search
// field 300 wide in its middle, and an avatar 32 wide at its end. Below it,
// in a column from x 28 to 772: Static Bloom, featured on a card 176 tall from
// y 60, with Play and Save; Recently Added, six albums in a row from y 260;
// and what plays, on a card 64 tall 20 above the bottom. Run with the
// Adwaita package.
export default function HomeBrand() {
  useEffect(() => Appearance.setColorScheme('dark'), []);
  return (
    <ToolbarView
      extendContentToTopEdge
      topBar={
        <HeaderBar
          start={<Text style={styles.wordmark}>encore</Text>}
          titleWidget={
            <View style={styles.search}>
              <Text style={styles.searchText}>Search artists and albums</Text>
            </View>
          }
          end={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Account"
              style={styles.avatar}>
              <Text style={styles.initial}>A</Text>
            </Pressable>
          }
        />
      }>
      <View style={styles.screen}>
        <View style={styles.featured}>
          <Cover album={featured} style={styles.featuredCover} />
          <View style={styles.featuredText}>
            <Text style={styles.kicker}>NEW ALBUM</Text>
            <Text style={styles.featuredTitle}>{featured.title}</Text>
            <Text style={styles.dim}>{featured.artist} · 10 songs · 41 min</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" style={[styles.pill, styles.play]}>
                <Text style={styles.playText}>Play</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={[styles.pill, styles.save]}>
                <Text style={styles.saveText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <Text style={styles.heading}>Recently Added</Text>
        <View style={styles.row}>
          {albums.slice(0, 6).map(album => (
            <Pressable
              key={album.title}
              accessibilityRole="button"
              accessibilityLabel={`Play ${album.title}`}
              style={styles.album}>
              <Cover album={album} style={styles.cover} />
              <Text style={styles.albumTitle}>{album.title}</Text>
              <Text style={styles.small}>{album.artist}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.player}>
          <Cover album={playing} style={styles.playerCover} />
          <View style={styles.song}>
            <Text style={styles.albumTitle}>{playing.song}</Text>
            <Text style={styles.small}>{playing.artist}</Text>
          </View>
          <View style={styles.progress}>
            <View style={styles.played} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Pause" style={styles.pause}>
            <View style={styles.pauseBar} />
            <View style={styles.pauseBar} />
          </Pressable>
        </View>
      </View>
    </ToolbarView>
  );
}

const accent = 'linear-gradient(to right, #ff7a59, #ff3d77)';

const styles = StyleSheet.create({
  screen: {flex: 1, paddingHorizontal: 28, paddingTop: 60, backgroundColor: '#0f0f16'},
  wordmark: {
    marginLeft: 6,
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  search: {
    width: 300,
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 17,
    backgroundColor: '#1d1d28',
  },
  searchText: {color: '#77778c', fontSize: 13},
  avatar: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    experimental_backgroundImage: accent,
  },
  initial: {color: '#ffffff', fontSize: 14, fontWeight: '800'},
  featured: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    height: 176,
    padding: 20,
    borderRadius: 20,
    experimental_backgroundImage: 'linear-gradient(to right, #5a1f73, #1a1530 75%)',
  },
  featuredCover: {width: 136, borderRadius: 12, boxShadow: '0 10px 24px rgba(0, 0, 0, 0.45)'},
  featuredText: {flex: 1, gap: 4},
  kicker: {color: '#ff8a6b', fontSize: 11, fontWeight: '800', letterSpacing: 1.5},
  featuredTitle: {color: '#ffffff', fontSize: 34, fontWeight: '900', letterSpacing: -1},
  dim: {color: '#b4b0cc', fontSize: 14},
  actions: {flexDirection: 'row', gap: 10, marginTop: 12},
  pill: {height: 36, justifyContent: 'center', paddingHorizontal: 24, borderRadius: 18},
  play: {backgroundColor: '#ffffff'},
  playText: {color: '#0f0f16', fontSize: 14, fontWeight: '800'},
  save: {borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.35)'},
  saveText: {color: '#ffffff', fontSize: 14, fontWeight: '700'},
  heading: {marginTop: 24, color: '#ffffff', fontSize: 20, fontWeight: '800'},
  row: {flexDirection: 'row', gap: 20, marginTop: 12},
  album: {flex: 1, gap: 2},
  cover: {marginBottom: 6, borderRadius: 12},
  albumTitle: {color: '#ffffff', fontSize: 13, fontWeight: '700'},
  small: {color: '#8a879f', fontSize: 12},
  player: {
    position: 'absolute',
    right: 28,
    bottom: 20,
    left: 28,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#1d1d28',
    boxShadow: '0 12px 30px rgba(0, 0, 0, 0.5)',
  },
  playerCover: {width: 40, borderRadius: 8},
  song: {width: 160},
  progress: {flex: 1, height: 4, borderRadius: 2, backgroundColor: '#33334a'},
  played: {width: '34%', height: 4, borderRadius: 2, experimental_backgroundImage: accent},
  pause: {
    width: 40,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 20,
    experimental_backgroundImage: accent,
  },
  pauseBar: {width: 4, height: 14, borderRadius: 2, backgroundColor: '#ffffff'},
});
