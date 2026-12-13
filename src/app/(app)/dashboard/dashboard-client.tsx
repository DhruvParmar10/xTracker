"use client";

import { useMemo, useState, useTransition } from "react";
import { MailIcon, PencilIcon, PlusIcon, RefreshCwIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ExpiryBadge } from "@/components/items/expiry-badge";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import { RenewItemDialog } from "@/components/items/renew-item-dialog";
import { getExpiryStatus, type ExpiryBand } from "@/lib/items/expiry";
import type {
  CategoryOption,
  ItemListRecord,
  MemberOption,
  RenewalHistoryRecord,
} from "@/lib/items/queries";
import { cn } from "cn";
import { sendTestReminderAction } from "./actions";

type DashboardClientProps = {
  items: ItemListRecord[];
  members: MemberOption[];
  categories: CategoryOption[];
  recentRenewals: RenewalHistoryRecord[];
  currentMemberId: string;
  currentMemberName: string;
  isAdmin: boolean;
  today: string;
};

const BAND_ACCENT: Record<ExpiryBand, string> = {
  red: "border-l-4 border-l-red-500",
  amber: "border-l-4 border-l-amber-500",
  green: "border-l-4 border-l-emerald-500",
};

export function DashboardClient({
  items,
  members,
  categories,
  recentRenewals,
  currentMemberId,
  currentMemberName,
  isAdmin,
  today,
}: DashboardClientProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemListRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<ItemListRecord | null>(null);
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [isTestPending, startTestTransition] = useTransition();

  function handleSendTestReminder() {
    setBanner(null);
    startTestTransition(async () => {
      const result = await sendTestReminderAction();
      if (!result.ok) {
        setBanner({ kind: "error", text: result.error });
        return;
      }
      setBanner({ kind: "success", text: result.message });
    });
  }

  const activeItems = useMemo(
    () => items.filter((item) => item.status === "active"),
    [items]
  );

  const counts = useMemo(() => {
    let red = 0;
    let amber = 0;
    let green = 0;
    for (const item of activeItems) {
      const { band } = getExpiryStatus(item.expiryDate, today);
      if (band === "red") red += 1;
      else if (band === "amber") amber += 1;
      else green += 1;
    }
    return { red, amber, green };
  }, [activeItems, today]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Signed in as{" "}
          <span className="font-medium text-foreground">
            {currentMemberName}
          </span>{" "}
          · Today ({today})
        </p>
        <div className="flex flex-wrap gap-2">
          {isAdmin ? (
            <Button
              type="button"
              variant="outline"
              disabled={isTestPending}
              onClick={handleSendTestReminder}
            >
              <MailIcon />
              {isTestPending ? "Sending test…" : "Send test reminder"}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
          >
            <PlusIcon />
            Add item
          </Button>
        </div>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-l-4 border-l-red-500">
          <CardHeader className="pb-2">
            <CardDescription>Expired or &lt; 30 days</CardDescription>
            <CardTitle className="text-2xl">{counts.red}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardHeader className="pb-2">
            <CardDescription>Upcoming (30–89 days)</CardDescription>
            <CardTitle className="text-2xl">{counts.amber}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader className="pb-2">
            <CardDescription>Healthy (90+ days)</CardDescription>
            <CardTitle className="text-2xl">{counts.green}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Active expiries ({activeItems.length})
        </h2>

        {activeItems.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No active items yet. Click{" "}
              <span className="font-medium">Add item</span> to start tracking
              expiries.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {activeItems.map((item) => {
              const expiry = getExpiryStatus(item.expiryDate, today);

              return (
                <Card
                  key={item.id}
                  className={cn("py-3", BAND_ACCENT[expiry.band])}
                >
                  <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{item.title}</span>
                        {item.idLast4 ? (
                          <span className="font-mono text-xs text-muted-foreground">
                            ••{item.idLast4}
                          </span>
                        ) : null}
                        {item.categoryName ? (
                          <Badge variant="secondary">{item.categoryName}</Badge>
                        ) : null}
                        <ExpiryBadge
                          expiryDate={item.expiryDate}
                          today={today}
                        />
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>Owner: {item.ownerName}</span>
                        <span>
                          Expires:{" "}
                          <span className="font-mono">{item.expiryDate}</span>
                        </span>
                        {item.watcherNames.length > 0 ? (
                          <span>Watchers: {item.watcherNames.join(", ")}</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setRenewTarget(item)}
                      >
                        <RefreshCwIcon />
                        Mark renewed
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingItem(item);
                          setFormOpen(true);
                        }}
                      >
                        <PencilIcon />
                        Edit
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent renewals</CardTitle>
          <CardDescription>
            Latest renewal history recorded in `renewals`.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentRenewals.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No renewals recorded yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Previous expiry</TableHead>
                  <TableHead>New expiry</TableHead>
                  <TableHead>Recorded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRenewals.map((renewal) => (
                  <TableRow key={renewal.id}>
                    <TableCell className="font-medium">
                      {renewal.itemTitle}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {renewal.oldExpiry}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {renewal.newExpiry}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {renewal.renewedAt.slice(0, 10)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ItemFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingItem={editingItem}
        members={members}
        categories={categories}
        defaultOwnerMemberId={currentMemberId}
        onSuccess={(message) => setBanner({ kind: "success", text: message })}
      />

      <RenewItemDialog
        item={renewTarget}
        onOpenChange={(open) => {
          if (!open) setRenewTarget(null);
        }}
        onSuccess={(message) => setBanner({ kind: "success", text: message })}
      />
    </div>
  );
}
