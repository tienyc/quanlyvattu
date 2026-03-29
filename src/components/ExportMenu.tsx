"use client";

interface ExportOption {
  label: string;
  icon: string;
  color: string;
  onPress: () => void;
}

interface ExportMenuProps {
  isOpen: boolean;
  onClose: () => void;
  options: ExportOption[];
  isExporting?: boolean;
}

export default function ExportMenu({ isOpen, onClose, options, isExporting }: ExportMenuProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-t-[2rem] shadow-2xl pb-8">
        <div className="w-10 h-1 bg-[#c3c5d7] rounded-full mx-auto mt-3 mb-4" />
        <p className="px-6 text-sm font-bold text-[#737686] mb-2 uppercase tracking-widest">Xuất báo cáo</p>

        {options.map((opt) => (
          <button
            key={opt.label}
            disabled={isExporting}
            onClick={() => { opt.onPress(); onClose(); }}
            className="w-full flex items-center gap-4 px-6 py-4 hover:bg-[#f9f9ff] active:bg-[#e9edff] transition-colors disabled:opacity-50"
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: opt.color + "22" }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "22px", color: opt.color }}>
                {opt.icon}
              </span>
            </div>
            <span className="font-bold text-[#141b2b] text-base">{opt.label}</span>
            <span className="material-symbols-outlined text-[#c3c5d7] ml-auto" style={{ fontSize: "20px" }}>
              chevron_right
            </span>
          </button>
        ))}

        {isExporting && (
          <div className="flex items-center justify-center gap-2 py-3 text-[#737686] text-sm">
            <span className="material-symbols-outlined animate-spin" style={{ fontSize: "18px" }}>autorenew</span>
            Đang xuất...
          </div>
        )}
      </div>
    </div>
  );
}
