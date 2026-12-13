import Link from "next/link";
import {
  ArrowRightIcon,
  BellRingIcon,
  CalendarClockIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { PerspectiveBackdrop } from "@/components/auth/perspective-backdrop";

export default function Home() {
  return (
    <PerspectiveBackdrop topActionHref="/login" topActionLabel="Sign in">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-lime-300 bg-[#d9f99d] px-3.5 py-1 text-xs font-semibold text-slate-900 shadow-xs">
          <ShieldCheckIcon className="size-3.5 text-slate-900" />
          <span>Invite-only household vault · Gmail OAuth</span>
        </div>

        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-slate-950 uppercase sm:text-5xl">
          Documents Expiry{" "}
          <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 bg-clip-text text-transparent">
            Tracker
          </span>
        </h1>

        <p className="mt-4 max-w-lg text-sm leading-6 text-slate-600 sm:text-base">
          Keep passports, driving licences, insurance policies, and
          subscriptions ahead of their expiry dates with automated reminders.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_28px_-6px_rgba(37,99,235,0.45)] transition hover:bg-blue-700"
          >
            <span>Open Dashboard</span>
            <ArrowRightIcon className="size-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/90 px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-xs backdrop-blur-md transition hover:border-blue-400 hover:bg-white"
          >
            Continue with Google
          </Link>
        </div>

        <div className="mt-10 grid w-full gap-3 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur-md">
            <div className="mb-2 inline-flex size-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <CalendarClockIcon className="size-4" />
            </div>
            <div className="text-xs font-semibold text-slate-950">
              Urgency bands
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Red under 30 days, amber under 90, green beyond.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur-md">
            <div className="mb-2 inline-flex size-8 items-center justify-center rounded-xl bg-[#d9f99d] text-slate-900">
              <BellRingIcon className="size-4" />
            </div>
            <div className="text-xs font-semibold text-slate-950">
              Smart reminders
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Configurable offsets with 2-day grace recovery.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur-md">
            <div className="mb-2 inline-flex size-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <ShieldCheckIcon className="size-4" />
            </div>
            <div className="text-xs font-semibold text-slate-950">
              Privacy first
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Stores only last 4 digits; invite-only Gmail sign-in.
            </p>
          </div>
        </div>
      </div>
    </PerspectiveBackdrop>
  );
}
