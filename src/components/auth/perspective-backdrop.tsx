import type { ReactNode } from "react";

export function PerspectiveBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full flex-1 flex-col overflow-hidden bg-[#f4f7fc] text-slate-950">
      {/* Bright architectural 3D perspective backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Bright sky-blue and lime ambient glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.16)_0%,rgba(217,249,157,0.22)_38%,rgba(244,247,252,0.95)_75%)]" />

        {/* Perspective tunnel SVG geometry in bright cobalt & periwinkle */}
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full opacity-95"
        >
          <defs>
            <linearGradient
              id="brightWallLeft"
              x1="0%"
              y1="50%"
              x2="100%"
              y2="50%"
            >
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient
              id="brightWallRight"
              x1="100%"
              y1="50%"
              x2="0%"
              y2="50%"
            >
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#a5b4fc" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient
              id="brightFloor"
              x1="50%"
              y1="100%"
              x2="50%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#bef264" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#bef264" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient
              id="brightCeiling"
              x1="50%"
              y1="0%"
              x2="50%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <polygon
            points="0,0 1440,0 1010,275 430,275"
            fill="url(#brightCeiling)"
          />
          <polygon
            points="430,625 1010,625 1440,900 0,900"
            fill="url(#brightFloor)"
          />
          <polygon
            points="0,0 430,275 430,625 0,900"
            fill="url(#brightWallLeft)"
          />
          <polygon
            points="1440,0 1010,275 1010,625 1440,900"
            fill="url(#brightWallRight)"
          />

          <g
            stroke="#3b82f6"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            fill="none"
          >
            <rect x="430" y="275" width="580" height="350" rx="14" />
            <rect
              x="315"
              y="200"
              width="810"
              height="500"
              rx="18"
              strokeOpacity="0.16"
            />
            <rect
              x="170"
              y="105"
              width="1100"
              height="690"
              rx="22"
              strokeOpacity="0.1"
            />
            <line x1="0" y1="0" x2="430" y2="275" />
            <line x1="1440" y1="0" x2="1010" y2="275" />
            <line x1="0" y1="900" x2="430" y2="625" />
            <line x1="1440" y1="900" x2="1010" y2="625" />
          </g>
        </svg>

        {/* Oversized perspective side typography */}
        <div className="pointer-events-none absolute inset-y-0 left-3 hidden items-center select-none md:flex">
          <span
            className="font-heading text-[84px] leading-none font-black tracking-tighter text-blue-600/20 lg:text-[112px]"
            style={{ transform: "perspective(520px) rotateY(42deg)" }}
          >
            TRACK
          </span>
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-3 hidden items-center select-none md:flex">
          <span
            className="font-heading text-[84px] leading-none font-black tracking-tighter text-indigo-600/20 lg:text-[112px]"
            style={{ transform: "perspective(520px) rotateY(-42deg)" }}
          >
            RENEW
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-4 hidden justify-center select-none sm:flex">
          <span
            className="font-heading text-[56px] leading-none font-black tracking-[0.14em] text-blue-600/15 lg:text-[72px]"
            style={{ transform: "perspective(480px) rotateX(48deg)" }}
          >
            ON TIME
          </span>
        </div>
      </div>

      {/* Center focal content */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
    </div>
  );
}
