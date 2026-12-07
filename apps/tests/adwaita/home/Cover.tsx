import {createContext, useContext} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';

import type {Album} from '../albums';

// Whether covers are round: the edit the website's home page shows Fast
// Refresh applying (HomeRefresh), as a change to the cover's own style, which
// the style a cover is given still overrides.
export const RoundCovers = createContext(false);

// An album's cover, square at the width its style gives it: its gradient,
// with its shape over it, in white, in places relative to its size.
export function Cover({album, style}: {album: Album; style?: StyleProp<ViewStyle>}) {
  const round = useContext(RoundCovers);
  const [top, bottom] = album.colors;
  return (
    <View
      style={[
        styles.cover,
        round && styles.round,
        {experimental_backgroundImage: `linear-gradient(to bottom, ${top}, ${bottom})`},
        style,
      ]}>
      <Shape shape={album.shape} />
    </View>
  );
}

function Shape({shape}: {shape: Album['shape']}) {
  switch (shape) {
    case 'sun':
      return <View style={[styles.circle, styles.sun]} />;
    case 'rings':
      return (
        <>
          {[90, 64, 38].map(size => (
            <View
              key={size}
              style={[
                styles.circle,
                styles.ring,
                {
                  width: `${size}%`,
                  height: `${size}%`,
                  top: `${(100 - size) / 2}%`,
                  left: `${(100 - size) / 2}%`,
                },
              ]}
            />
          ))}
        </>
      );
    case 'stripes':
      return (
        <View style={styles.stripes}>
          {[0.7, 0.5, 0.35, 0.2].map(opacity => (
            <View key={opacity} style={[styles.stripe, {opacity}]} />
          ))}
        </View>
      );
    case 'bars':
      return (
        <View style={styles.bars}>
          {[50, 80, 35, 95, 60].map((height, index) => (
            <View key={index} style={[styles.bar, {height: `${height}%`}]} />
          ))}
        </View>
      );
    case 'hills':
      return (
        <>
          <View style={[styles.circle, styles.hill, {left: '-30%', bottom: '-55%'}]} />
          <View style={[styles.circle, styles.hill, {right: '-40%', bottom: '-65%'}]} />
        </>
      );
    case 'diamond':
      return <View style={styles.diamond} />;
  }
}

const styles = StyleSheet.create({
  cover: {aspectRatio: 1, overflow: 'hidden', borderRadius: 10},
  round: {borderRadius: 9999},
  circle: {position: 'absolute', borderRadius: 9999},
  sun: {
    left: '22%',
    bottom: '-28%',
    width: '56%',
    height: '56%',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    boxShadow: '0 0 40px rgba(255, 255, 255, 0.6)',
  },
  ring: {borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.55)'},
  stripes: {position: 'absolute', right: 0, bottom: '14%', left: 0, gap: 6},
  stripe: {height: 8, backgroundColor: '#ffffff'},
  bars: {
    position: 'absolute',
    top: '20%',
    right: '16%',
    bottom: '20%',
    left: '16%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  bar: {flex: 1, borderRadius: 9999, backgroundColor: 'rgba(255, 255, 255, 0.75)'},
  hill: {width: '110%', height: '110%', backgroundColor: 'rgba(255, 255, 255, 0.35)'},
  diamond: {
    position: 'absolute',
    top: '28%',
    left: '28%',
    width: '44%',
    height: '44%',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    transform: [{rotate: '45deg'}],
  },
});
