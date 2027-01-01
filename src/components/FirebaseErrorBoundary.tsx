import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class FirebaseErrorBoundary extends React.Component<Props, State> {
  declare props: Readonly<Props>;
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let display = error?.message || 'Error inesperado en la aplicación.';
    try {
      const parsed = JSON.parse(display);
      if (parsed && typeof parsed === 'object' && parsed.error) {
        display = parsed.error.includes('Quota exceeded')
          ? 'Se alcanzó el límite diario gratuito de Firebase Firestore. El cupo se restablecerá a medianoche (hora del Pacífico).'
          : `Error de sincronización (${parsed.operationType || 'operación'} en ${parsed.path || 'base de datos'}): ${parsed.error}`;
      }
    } catch {
      // Plain error string
    }
    return { hasError: true, errorMessage: display };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('FirebaseErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-black flex items-center justify-center p-4 antialiased font-sans">
          <div className="w-full max-w-md bg-[#101116] border-2 border-white rounded-2xl p-7 text-white space-y-5 shadow-[0_0_35px_rgba(255,255,255,0.1)]">
            <div className="flex items-center gap-3 text-red-500">
              <ShieldAlert className="w-7 h-7 shrink-0" />
              <h2 className="text-lg font-black uppercase tracking-wide text-white">
                Error de Conexión
              </h2>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-sm cursor-pointer transition-all"
            >
              <RotateCcw className="w-4 h-4 text-emerald-400" />
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
