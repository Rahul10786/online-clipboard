import React from "react";

// Handcrafted custom logo SVG representing overlapping glowing clipboards
export const LogoSVG = ({ className = "w-6 h-6" }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient id="logo-grad-1" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#a78bfa" />
        <stop offset="100%" stopColor="#8b5cf6" />
      </linearGradient>
      <linearGradient id="logo-grad-2" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="rgba(255,255,255,0.4)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0.05)" />
      </linearGradient>
    </defs>
    {/* Base board */}
    <rect
      x="4"
      y="6"
      width="12"
      height="14"
      rx="3"
      fill="url(#logo-grad-1)"
      className="shadow-sm"
    />
    {/* Overlapping clipboard top overlay */}
    <rect
      x="8"
      y="4"
      width="12"
      height="14"
      rx="3"
      fill="url(#logo-grad-2)"
      stroke="rgba(255,255,255,0.15)"
      strokeWidth="1"
      backdrop-filter="blur(5px)"
    />
    {/* Clip hook */}
    <path
      d="M9 3C9 2.44772 9.44772 2 10 2H14C14.5523 2 15 2.44772 15 3V4H9V3Z"
      fill="#ffffff"
    />
    <circle cx="14" cy="11" r="1.5" fill="#ffffff" opacity="0.9" />
    <path
      d="M12 15H16M12 17H15"
      stroke="#ffffff"
      strokeWidth="1.5"
      strokeLinecap="round"
      opacity="0.8"
    />
  </svg>
);

// Abstract curved grid SVG for decorative background depth
export const DecorativeGridSVG = () => (
  <svg
    className="absolute inset-0 w-full h-full opacity-10 pointer-events-none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <pattern id="grid-pattern" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--text)" strokeWidth="0.5" opacity="0.15" />
      </pattern>
      <radialGradient id="mesh-fade" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255,255,255,1)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
      </radialGradient>
      <linearGradient id="neon-grad" x1="0" y1="0" x2="1000" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#8b5cf6" />
        <stop offset="50%" stopColor="#d946ef" />
        <stop offset="100%" stopColor="#06b6d4" />
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#grid-pattern)" />
    {/* Intersecting neon visual curves */}
    <path
      d="M-100 200 C 300 500, 800 -200, 1200 300"
      stroke="url(#neon-grad)"
      strokeWidth="2"
      fill="none"
      opacity="0.25"
      className="animate-wave"
    />
    <path
      d="M1200 100 C 800 600, 300 0, -100 400"
      stroke="url(#neon-grad)"
      strokeWidth="1.5"
      fill="none"
      opacity="0.18"
      className="animate-wave-reverse"
    />
  </svg>
);
