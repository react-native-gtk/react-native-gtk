import {StarIcon} from '@react-native-gtk/icons';
import {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

const STEPS = 200;

const color = (step: number) => `rgb(${step % 256}, ${(step * 3) % 256}, ${(step * 7) % 256})`;

// Icons of 32 by 32 in a row from (24, 24): one that keeps its color, one
// that follows the theme, and one that goes through many colors, one a
// millisecond or so, and ends red. So the stylesheet takes more styles than it
// keeps, without losing those still in use. Logs "Icon colors: done" once it
// is red.
export default function IconColors() {
  const [step, setStep] = useState(0);
  useLogWhenDone('Icon colors: done', step === STEPS);
  useEffect(() => {
    if (step === STEPS) {
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), 1);
    return () => clearTimeout(timer);
  }, [step]);
  return (
    <View style={styles.row}>
      <StarIcon size={32} color="#1c71d8" />
      <StarIcon size={32} />
      <StarIcon size={32} color={step === STEPS ? '#e01b24' : color(step)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', gap: 24, padding: 24},
});
