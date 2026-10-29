import {TurboModuleRegistry, type TurboModule} from 'react-native';

export interface Spec extends TurboModule {
  // A greeting for `name`, from native code.
  greet(name: string): string;
  // The version of GTK the package runs with.
  getGtkVersion(): string;
}

export default TurboModuleRegistry.getEnforcing<Spec>('TestPackage');
