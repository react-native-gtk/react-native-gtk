import {useState, type ReactNode} from 'react';
import {ActivityIndicator, StyleSheet, Switch, Text, View} from 'react-native';

// Switches in rows 40 high from (24, 24); the first, at (24, 24), is
// controlled and counts its changes. Indicators are in a row at y 300.
export default function Controls() {
  const [value, setValue] = useState(false);
  const [changes, setChanges] = useState(0);
  return (
    <View style={styles.screen}>
      <Row label={`Controlled: ${value ? 'on' : 'off'}, ${changes} changes`}>
        <Switch
          value={value}
          onValueChange={next => {
            setValue(next);
            setChanges(count => count + 1);
          }}
        />
      </Row>
      <Row label="Off">
        <Switch value={false} />
      </Row>
      <Row label="On">
        <Switch value={true} />
      </Row>
      <Row label="Disabled">
        <Switch value={true} disabled />
      </Row>
      <Row label="Colors">
        <Switch
          value={true}
          trackColor={{false: '#e01b24', true: '#33d17a'}}
          thumbColor="#f6d32d"
        />
      </Row>
      <View style={styles.indicators}>
        <ActivityIndicator />
        <ActivityIndicator size="large" />
        <ActivityIndicator size="large" color="#e01b24" />
        <ActivityIndicator size={60} color="#3584e4" />
        <ActivityIndicator animating={false} />
        <ActivityIndicator animating={false} hidesWhenStopped={false} />
      </View>
    </View>
  );
}

function Row({label, children}: {label: string; children: ReactNode}) {
  return (
    <View style={styles.row}>
      {children}
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24},
  row: {height: 40, flexDirection: 'row', alignItems: 'center', gap: 16},
  label: {fontSize: 15, color: '#3d3846'},
  indicators: {
    position: 'absolute',
    left: 24,
    top: 300,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 32,
  },
});
