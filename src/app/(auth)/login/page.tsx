import { Suspense } from "react";
import { LockIcon } from "lucide-react";
import { PerspectiveBackdrop } from "@/components/auth/perspective-backdrop";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <PerspectiveBackdrop topActionHref="/dashboard" topActionLabel="Dashboard">
      <div className="w-full max-w-md rounded-3xl border border-blue-200/80 bg-white/92 p-7 shadow-[0_24px_70px_-20px_rgba(37,99,235,0.22)] backdrop-blur-xl sm:p-8">
        <div className="mb-6 space-y-2 text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-lime-300 bg-[#d9f99d] px-3 py-1 text-[11px] font-semibold tracking-wider text-slate-900 uppercase">
            <LockIcon className="size-3 text-slate-900" />
            <span>Invited Gmail Only</span>
          </div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-slate-950">
            Sign in to your vault
          </h1>
          <p className="text-sm text-slate-600">
            Access is restricted to pre-invited household Gmail accounts.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-11 animate-pulse rounded-full bg-slate-100" />
          }
        >
          <LoginForm />
        </Suspense>

        <p className="mt-5 text-center text-xs text-slate-500">
          Ask your household admin if your Gmail hasn’t been added yet.
        </p>
      </div>
    </PerspectiveBackdrop>
  );
}
