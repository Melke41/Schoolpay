import { Component, type ErrorInfo, type ReactNode } from 'react';
import * as Sentry from '@sentry/react';
import { Button } from './Button';
import { Card } from './Card';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (import.meta.env.VITE_SENTRY_DSN) {
      Sentry.captureException(error, {
        extra: { componentStack: errorInfo.componentStack },
      });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleGoHome = () => {
    window.location.href = '/admin/dashboard';
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex items-center justify-center p-6 min-h-[300px]">
          <Card className="max-w-md w-full text-center border-amber-200 bg-amber-50/40" padding="lg">
            <div className="text-4xl mb-3 select-none">⚠️</div>
            <h2 className="text-[20px] md:text-[18px] font-bold text-gray-900 mb-2">Something went wrong</h2>
            <p className="text-[18px] md:text-[16px] text-gray-600 mb-6">
              This section could not be loaded. Please try again or return to the dashboard.
            </p>
            <div className="flex items-center justify-center gap-3">
              <Button variant="primary" size="md" onClick={this.handleReset}>
                Try Again
              </Button>
              <Button variant="secondary" size="md" onClick={this.handleGoHome}>
                Go to Dashboard
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
