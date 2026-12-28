import React from "react";

export default function PawBoostLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="36" height="36" rx="8" fill="#1F6B50" />
      <circle cx="11.2" cy="14.2" r="2.4" fill="#fff" />
      <circle cx="15.7" cy="10.4" r="2.4" fill="#fff" />
      <circle cx="20.3" cy="10.4" r="2.4" fill="#fff" />
      <circle cx="24.8" cy="14.2" r="2.4" fill="#fff" />
      <path
        d="M18 15.2C14.8 15.2 11.4 18.4 11.4 22.1C11.4 24.4 13.1 25.8 15.2 25.8C16.5 25.8 17.3 25.2 18 24.5C18.7 25.2 19.5 25.8 20.8 25.8C22.9 25.8 24.6 24.4 24.6 22.1C24.6 18.4 21.2 15.2 18 15.2Z"
        fill="#FBE7DF"
      />
      <path d="M15.4 21.3L18 18.7L20.6 21.3" stroke="#E0705A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
