import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { firebaseConfig } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  upgradeUrl?: string;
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
    let displayMsg = error.message || 'Ocorreu um erro inesperado na aplicação.';
    let upgradeUrl: string | undefined;

    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          displayMsg =
            'Limite diário gratuito do Firestore atingido. A cota é renovada automaticamente à meia-noite (Horário do Pacífico).';
          upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          displayMsg = `Permissão negada ao acessar "${parsed.path || 'recurso'}" (${parsed.operationType || 'operação'}). Verifique seu perfil de acesso.`;
        } else {
          displayMsg = parsed.error;
        }
      }
    } catch {
      // plain string error
    }

    return { hasError: true, message: displayMsg, upgradeUrl };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0B0D] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#141418] border border-zinc-800 rounded-xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold font-display">Atenção na Barbearia Uchoa</h2>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">{this.state.message}</p>
            {this.state.upgradeUrl && (
              <a
                href={this.state.upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-xs font-medium text-[#D4AF37] underline hover:text-[#E5C158]"
              >
                Abrir console do Firestore para gerenciar plano
              </a>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Recarregar sistema
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
