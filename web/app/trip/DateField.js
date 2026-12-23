"use client";
import { useRef } from "react";

// Same fix as the Fare Check artifact: inputMode="numeric" gives phones a digits-only keypad
// with no "/" key at all, so the slashes have to be inserted automatically as the person types
// digits -- never typed by them.
export default function DateField({ name, defaultValue, label }) {
  const ref = useRef(null);
  function onInput(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
    let out = digits;
    if (digits.length > 4) out = digits.slice(0, 2) + "/" + digits.slice(2, 4) + "/" + digits.slice(4);
    else if (digits.length > 2) out = digits.slice(0, 2) + "/" + digits.slice(2);
    e.target.value = out;
  }
  return (
    <label>
      {label}
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        name={name}
        placeholder="DD/MM/YYYY"
        maxLength={10}
        autoComplete="off"
        defaultValue={defaultValue}
        onInput={onInput}
      />
    </label>
  );
}
