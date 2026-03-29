"use client";

import { useState, ChangeEvent } from "react";

interface MoneyInputProps {
  value: number;
  onChange: (n: number) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  suffix?: string; // e.g. "/ bao", "/ tấn"
}

/**
 * Number input that auto-formats with thousand-separator commas (vi-VN locale).
 * Internally stores/returns the raw integer (VNĐ).
 */
export default function MoneyInput({
  value,
  onChange,
  placeholder = "0",
  className = "",
  autoFocus,
  suffix,
}: MoneyInputProps) {
  const [display, setDisplay] = useState(value > 0 ? value.toLocaleString("vi-VN") : "");
  const [prevValue, setPrevValue] = useState(value);

  // Sync display when parent updates value externally (derived state pattern)
  if (prevValue !== value) {
    setPrevValue(value);
    setDisplay(value > 0 ? value.toLocaleString("vi-VN") : "");
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value.replace(/[^0-9]/g, "");
    if (!raw) {
      setDisplay("");
      onChange(0);
      return;
    }
    const num = parseInt(raw, 10);
    setDisplay(num.toLocaleString("vi-VN"));
    onChange(num);
  }

  return (
    <div className="relative w-full">
      <input
        type="text"
        inputMode="numeric"
        value={display}
        onChange={handleChange}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={className}
      />
      {suffix && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#737686] font-bold pointer-events-none">
          {suffix}
        </span>
      )}
    </div>
  );
}
