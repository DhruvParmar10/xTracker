import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <main className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Documents Expiry Tracker</CardTitle>
            <CardDescription>
              Invite-only sign in. Continue with an invited household Gmail
              account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense
              fallback={
                <div className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
              }
            >
              <LoginForm />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
