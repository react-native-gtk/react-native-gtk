import {TurboModuleRegistry, type TurboModule} from 'react-native';

export interface Spec extends TurboModule {
  // A greeting for `name`, from native code.
  greet(name: string): string;
  // The version of GTK the package runs with.
  getGtkVersion(): string;
  // GTK's application signals the package has heard, in order.
  getApplicationEvents(): Array<string>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('TestPackage');
