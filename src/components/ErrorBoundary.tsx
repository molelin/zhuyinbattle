import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '發生未預期的錯誤',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#0e1017] text-[#f3efe6] flex items-center justify-center p-6">
        <div className="hd2d-panel hd2d-frame-gold rounded-xl max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#3b151e] border border-[#fb7185]/60 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-[#fda4af]" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#fde68a]">
            連線或畫面發生異常
          </h1>
          <p className="text-xs text-[#cbd5e1] leading-relaxed break-words">
            {this.state.errorMessage.includes('Quota exceeded')
              ? '今日雲端資料庫免費額度已達上限，將於明日（太平洋時間午夜）自動重置；你仍可先暢玩單人冒險。'
              : '遊戲遇到暫時性錯誤，請重新整理頁面以恢復正常。'}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#e0b354] text-[#11131a] text-sm font-bold hover:bg-[#f2ca70] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            重新整理頁面
          </button>
        </div>
      </div>
    );
  }
}
