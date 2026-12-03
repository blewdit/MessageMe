import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Непредвиденная ошибка интерфейса',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Ошибка отображения:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F6F8] dark:bg-[#070B14] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-neutral-200 dark:border-slate-800 p-7 text-center shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold text-[#141416] dark:text-slate-100">
              Произошёл сбой отображения
            </h1>
            <p className="mt-2 text-xs text-neutral-500 dark:text-slate-400 leading-relaxed">
              Страница остановлена для защиты от циклической перезагрузки. Нажмите кнопку ниже,
              чтобы восстановить работу приложения.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 h-11 px-5 rounded-xl bg-[#FF5238] dark:bg-blue-600 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer hover:opacity-95"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Обновить страницу</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
