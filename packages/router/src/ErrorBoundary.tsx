import {StatusPage} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {Component, type ComponentType, createContext, type ReactNode} from 'react';

import type {ErrorBoundaryProps} from './routes';

// What shows for a route that threw, without an ErrorBoundary of its own or
// of a layout around it: a status page with the error, as NotFoundPage shows
// what matches nothing.
function RouterErrorPage({error, retry}: ErrorBoundaryProps) {
  return (
    <StatusPage title="Something Went Wrong" description={error.message}>
      <Button title="Try Again" shape="pill" appearance="suggested" onPress={retry} />
    </StatusPage>
  );
}

// The ErrorBoundary of the nearest route that has one, for the routes in it.
export const ErrorBoundaryContext =
  createContext<ComponentType<ErrorBoundaryProps>>(RouterErrorPage);

type Props = {fallback: ComponentType<ErrorBoundaryProps>; children: ReactNode};

// A route, or its fallback with what it threw while rendering. React still
// reports the error.
type State = {error: Error | null};

export class RouteErrorBoundary extends Component<Props, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: unknown) {
    return {error: error instanceof Error ? error : new Error(String(error))};
  }

  retry = () => this.setState({error: null});

  render() {
    const {error} = this.state;
    const {fallback: Fallback, children} = this.props;
    return error == null ? children : <Fallback error={error} retry={this.retry} />;
  }
}
