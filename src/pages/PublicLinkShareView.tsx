import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, ExternalLink, Printer, QrCode } from 'lucide-react';
import { useShopData } from '../contexts/ShopDataContext';
import { buildPublicBookingUrl } from '../lib/whatsapp';

interface PublicLinkShareViewProps {
  onOpenPublicPreview: () => void;
}

export function PublicLinkShareView({ onOpenPublicPreview }: PublicLinkShareViewProps) {
  const { publicSettings } = useShopData();
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const publicUrl = buildPublicBookingUrl();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadSvg = () => {
    const svg = qrWrapperRef.current?.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qrcode-barbearia-uchoa.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold font-display text-zinc-100">
            Link Público de Agendamento
          </h2>
          <p className="text-sm text-zinc-400">
            Envie este link na bio do Instagram, WhatsApp ou imprima o QR Code no balcão para os clientes agendarem sozinhos.
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 flex items-center justify-between gap-3">
          <span className="text-xs font-mono text-zinc-300 truncate">{publicUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiado' : 'Copiar link'}
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenPublicPreview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B1B21] border border-zinc-700 text-sm font-medium text-zinc-100 hover:border-[#D4AF37] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-[#D4AF37]" />
            Abrir página pública
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-800 text-sm text-zinc-300 hover:bg-zinc-800/60 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Baixar QR Code (SVG)
          </button>
        </div>

        <div className="pt-4 border-t border-zinc-800 space-y-2 text-xs text-zinc-400">
          <p className="font-medium text-zinc-200">O que o cliente faz nesta página:</p>
          <ul className="space-y-1 list-disc list-inside text-zinc-400">
            <li>Escolhe serviço, barbeiro e data com horários livres em tempo real</li>
            <li>Bloqueio automático de horários ocupados, folgas e salas em manutenção</li>
            <li>Recebe confirmação automática e link para confirmar ou cancelar</li>
          </ul>
        </div>
      </div>

      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-8 flex flex-col items-center justify-center text-center space-y-5">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#E5C158]">
          <QrCode className="w-4 h-4" />
          <span>Placa de Balcão · {publicSettings.shopName}</span>
        </div>

        <div
          ref={qrWrapperRef}
          className="p-6 rounded-2xl bg-white border-4 border-[#D4AF37]"
        >
          <QRCodeSVG
            value={publicUrl}
            size={210}
            bgColor="#FFFFFF"
            fgColor="#0B0B0D"
            level="M"
          />
        </div>

        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-semibold text-zinc-100">
            Aponte a câmera para agendar
          </p>
          <p className="text-xs text-zinc-400">
            Sem baixar aplicativo · Confirmação instantânea pelo WhatsApp
          </p>
        </div>
      </div>
    </div>
  );
}
