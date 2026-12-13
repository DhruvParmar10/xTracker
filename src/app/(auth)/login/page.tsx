import Image from "next/image";
import { Suspense } from "react";
import { PerspectiveBackdrop } from "@/components/auth/perspective-backdrop";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <PerspectiveBackdrop>
      <div className="w-full max-w-md rounded-3xl border border-white/70 bg-white/35 p-4 shadow-[0_28px_80px_-20px_rgba(37,99,235,0.28)] ring-1 ring-white/50 backdrop-blur-2xl sm:p-5">
        <div className="relative overflow-hidden rounded-2xl border border-white/70 bg-white/45 shadow-sm">
          <Image
            src="/images/login-vault.jpg"
            alt="Glassmorphic passport, ID card, and verification shield"
            width={1280}
            height={720}
            priority
            className="h-48 w-full object-cover sm:h-52"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white/75 to-transparent" />
          <div className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/70 px-3 py-1 backdrop-blur-md">
            <span className="flex size-5 items-center justify-center rounded-md bg-slate-950 font-heading text-[10px] font-bold text-white">
              DX
            </span>
            <span className="font-heading text-xs font-bold tracking-tight text-slate-950">
              Expiry Vault
            </span>
          </div>
        </div>

        <div className="space-y-4 px-2 pt-5 pb-2 text-center">
          <h1 className="font-heading text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            Every renewal, on time.
          </h1>

          <Suspense
            fallback={
              <div className="h-11 animate-pulse rounded-full bg-white/55" />
            }
          >
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </PerspectiveBackdrop>
  );
}
