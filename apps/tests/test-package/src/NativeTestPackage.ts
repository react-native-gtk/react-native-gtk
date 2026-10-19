import {TurboModuleRegistry, type TurboModule} from 'react-native';

export interface Spec extends TurboModule {
  // A greeting for `name`, from native code.
  greet(name: string): string;
  // The version of GTK the package runs with.
  getGtkVersion(): string;
}

// Null in an app that does not link the package.
export default TurboModuleRegistry.get<Spec>('TestPackage');
