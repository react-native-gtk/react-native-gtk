import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

export interface NativeProps extends ViewProps {
  /** How full it is. */
  value?: CodegenTypes.WithDefault<CodegenTypes.Double, 0>;
  /** How many steps it has. */
  steps: CodegenTypes.Int32;
  /** Its least value, or none. */
  min?: CodegenTypes.WithDefault<CodegenTypes.Float, null>;
  /** When it fills. */
  onFull?: CodegenTypes.DirectEventHandler<Readonly<{value: CodegenTypes.Double}>>;
}

/** A gauge. */
export default codegenNativeComponent<NativeProps>('FixtureGauge') as HostComponent<NativeProps>;
