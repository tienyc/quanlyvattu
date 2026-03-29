"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/vat-tu",    icon: "format_list_bulleted", label: "Vật tư",    fill: false },
  { href: "/kho",       icon: "inventory_2",          label: "Kho",       fill: true  },
  { href: "/tai-chinh", icon: "account_balance",      label: "Tài chính", fill: false },
  { href: "/tro-ly",    icon: "smart_toy",            label: "Trợ lý",    fill: false },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 w-full h-[88px] z-50 bg-white shadow-[0_-8px_24px_rgba(20,27,43,0.06)] rounded-t-[2.5rem] flex justify-around items-center px-4 pb-2">
      {tabs.map((tab) => {
        const isActive = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex flex-col items-center justify-center rounded-[1.5rem] px-4 py-2 min-w-[60px] transition-all active:scale-90 ${
              isActive
                ? "bg-[#e9edff] text-[#1a56db]"
                : "text-[#44474e]"
            }`}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: "24px",
                fontVariationSettings: isActive && tab.fill
                  ? "'FILL' 1, 'wght' 500, 'GRAD' 0, 'opsz' 24"
                  : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
              }}
            >
              {tab.icon}
            </span>
            <span className="font-bold text-[10px] mt-0.5">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
