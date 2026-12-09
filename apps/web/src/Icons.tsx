import React from "react";

const base = {
  width: 15,
  height: 15,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "square" as const,
  strokeLinejoin: "miter" as const,
  "aria-hidden": true as const,
};

export const IconSelect = () => (
  <svg {...base}>
    <path d="M3 2l9 5-4 1.5L6.5 13 3 2z" />
  </svg>
);

export const IconRazor = () => (
  <svg {...base}>
    <rect x="2" y="4" width="12" height="8" />
    <path d="M6 4v8M10 4v8" />
  </svg>
);

export const IconSplit = () => (
  <svg {...base}>
    <path d="M8 1v14M2 5h4M10 5h4M2 11h4M10 11h4" />
  </svg>
);

export const IconMarker = () => (
  <svg {...base}>
    <path d="M4 2v12M4 2h8l-2 3 2 3H4" />
  </svg>
);

export const IconClipMarker = () => (
  <svg {...base}>
    <rect x="4" y="4" width="8" height="8" />
  </svg>
);

export const IconTrash = () => (
  <svg {...base}>
    <path d="M3 4h10M6 4V2h4v2M5 4v9h6V4" />
  </svg>
);

export const IconMagnet = () => (
  <svg {...base}>
    <path d="M4 3v6a4 4 0 0 0 8 0V3M4 5h2M10 5h2" />
  </svg>
);

export const IconEye = () => (
  <svg {...base}>
    <path d="M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.5 4.5-7 4.5S1 8 1 8z" />
    <rect x="6.5" y="6.5" width="3" height="3" />
  </svg>
);

export const IconMute = () => (
  <svg {...base}>
    <path d="M2 6h3l4-3v10L5 10H2V6zM11 6l3 4M14 6l-3 4" />
  </svg>
);

export const IconSolo = () => (
  <svg {...base}>
    <path d="M3 10V7a5 5 0 0 1 10 0v3" />
    <rect x="2" y="9" width="2.5" height="4" />
    <rect x="11.5" y="9" width="2.5" height="4" />
  </svg>
);

export const IconLock = ({ locked }: { locked: boolean }) => (
  <svg {...base}>
    <rect x="3" y="7" width="10" height="7" />
    <path d={locked ? "M5 7V4a3 3 0 0 1 6 0v3" : "M5 7V4a3 3 0 0 1 6 0"} />
  </svg>
);

export const IconUndo = () => (
  <svg {...base}>
    <path d="M6 4L2 8l4 4M2 8h8a3 3 0 0 1 0 6H7" />
  </svg>
);

export const IconRedo = () => (
  <svg {...base}>
    <path d="M10 4l4 4-4 4M14 8H6a3 3 0 0 0 0 6h3" />
  </svg>
);

export const IconPlay = () => (
  <svg {...base}>
    <polygon points="4,2 13,8 4,14" fill="currentColor" stroke="none" />
  </svg>
);

export const IconPause = () => (
  <svg {...base}>
    <rect x="3" y="2" width="3.5" height="12" fill="currentColor" stroke="none" />
    <rect x="9.5" y="2" width="3.5" height="12" fill="currentColor" stroke="none" />
  </svg>
);

export const IconGuides = () => (
  <svg {...base}>
    <rect x="2" y="2" width="12" height="12" />
    <rect x="5" y="5" width="6" height="6" />
  </svg>
);

export const IconPlus = () => (
  <svg {...base}>
    <path d="M8 2v12M2 8h12" />
  </svg>
);

export const IconUnlink = () => (
  <svg {...base}>
    <path d="M6 5H3v6h3M10 5h3v6h-3M5 8h2M9 8h2M8 3v2M8 11v2" />
  </svg>
);
