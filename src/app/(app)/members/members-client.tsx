"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  MailIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UserPlusIcon,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Member } from "@/db/schema";
import { getMemberAvatarTint } from "@/lib/items/category-visuals";
import { cn } from "cn";
import {
  memberFormSchema,
  type MemberFormValues,
} from "@/lib/validations/member";
import {
  createMemberAction,
  deleteMemberAction,
  sendMemberInviteAction,
  updateMemberAction,
} from "./actions";

type MembersClientProps = {
  members: Member[];
  currentMemberId: string;
};

export function MembersClient({
  members,
  currentMemberId,
}: MembersClientProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: {
      name: "",
      email: "",
      whatsappNumber: "",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    },
  });

  function openCreateDialog() {
    setEditingMember(null);
    setFormError(null);
    form.reset({
      name: "",
      email: "",
      whatsappNumber: "",
      role: "member",
      hasAlertsEnabled: true,
      sendInvite: true,
    });
    setDialogOpen(true);
  }

  function openEditDialog(member: Member) {
    setEditingMember(member);
    setFormError(null);
    form.reset({
      name: member.name,
      email: member.email ?? "",
      whatsappNumber: member.whatsappNumber ?? "",
      role: member.role,
      hasAlertsEnabled: member.hasAlertsEnabled,
      sendInvite: false,
    });
    setDialogOpen(true);
  }

  function onSubmit(values: MemberFormValues) {
    setFormError(null);
    startTransition(async () => {
      const result = editingMember
        ? await updateMemberAction(editingMember.id, values)
        : await createMemberAction(values);

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      setBanner({ kind: "success", text: result.message });
      setDialogOpen(false);
    });
  }

  function handleInvite(memberId: string) {
    setBanner(null);
    startTransition(async () => {
      const result = await sendMemberInviteAction(memberId);
      if (!result.ok) {
        setBanner({ kind: "error", text: result.error });
        return;
      }
      setBanner({ kind: "success", text: result.message });
    });
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setBanner(null);
    startTransition(async () => {
      const result = await deleteMemberAction(deleteTarget.id);
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setDeleteTarget(null);
      setBanner({ kind: "success", text: result.message });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Manage household members, E.164 WhatsApp numbers, alert opt-ins, and
          invited Gmail accounts.
        </p>
        <Button
          onClick={openCreateDialog}
          className="rounded-full px-4 shadow-sm"
        >
          <PlusIcon />
          Add member
        </Button>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="overflow-hidden rounded-2xl border-slate-200/80 bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-lg font-semibold text-slate-950">
            Household members ({members.length})
          </CardTitle>
          <CardDescription>
            Only invited @gmail.com accounts can sign in with Google. Admins
            manage members and categories.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {members.length === 0 ? (
            <p className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">
              No members yet. Add your first household member.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-slate-100">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="pl-6">Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Alerts</TableHead>
                    <TableHead>Sign-in</TableHead>
                    <TableHead className="pr-6 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((member) => {
                    const initials = member.name
                      .split(/\s+/)
                      .map((part) => part[0] ?? "")
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();

                    return (
                      <TableRow
                        key={member.id}
                        className="hover:bg-slate-50/70"
                      >
                        <TableCell className="pl-6 font-medium text-slate-950">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                                getMemberAvatarTint(member.name)
                              )}
                            >
                              {initials || "M"}
                            </span>
                            <span>{member.name}</span>
                            {member.id === currentMemberId ? (
                              <span className="rounded-md bg-[#d6f55d] px-1.5 py-0.5 text-[11px] font-semibold text-slate-950">
                                you
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600">
                          {member.email ?? "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-500 tabular-nums">
                          {member.whatsappNumber ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
                              member.role === "admin"
                                ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            )}
                          >
                            {member.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                              member.hasAlertsEnabled
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                member.hasAlertsEnabled
                                  ? "bg-emerald-500"
                                  : "bg-slate-400"
                              )}
                            />
                            {member.hasAlertsEnabled ? "Enabled" : "Muted"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {member.authUserId ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              <span className="size-1.5 rounded-full bg-emerald-500" />
                              Active
                            </span>
                          ) : member.email ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-xs font-medium text-[#1d4ed8]">
                              <span className="size-1.5 rounded-full bg-primary" />
                              Invited
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">
                              No login
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          <div className="flex justify-end gap-1.5">
                            {member.email && !member.authUserId ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => handleInvite(member.id)}
                                className="rounded-full border-slate-200/90 bg-white hover:bg-slate-50"
                              >
                                <MailIcon />
                                Allow OAuth
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditDialog(member)}
                              className="rounded-full text-slate-600 hover:text-slate-950"
                            >
                              <PencilIcon />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={
                                isPending || member.id === currentMemberId
                              }
                              title={
                                member.id === currentMemberId
                                  ? "You cannot delete your own account while signed in"
                                  : undefined
                              }
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(member);
                              }}
                              className="rounded-full text-slate-600 hover:text-red-700 disabled:opacity-40"
                            >
                              <Trash2Icon className="text-destructive" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlusIcon className="size-4" />
              {editingMember ? "Edit member" : "Add household member"}
            </DialogTitle>
            <DialogDescription>
              {editingMember
                ? "Update contact info, role, or notification preferences."
                : "Add a family member with an invited @gmail.com address for Google sign-in."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="member-name">Name</Label>
              <Input
                id="member-name"
                placeholder="Asha"
                {...form.register("name")}
              />
              {form.formState.errors.name ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-email">Gmail address</Label>
              <Input
                id="member-email"
                type="email"
                placeholder="asha@gmail.com"
                {...form.register("email")}
              />
              {form.formState.errors.email ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-whatsapp">WhatsApp number (E.164)</Label>
              <Input
                id="member-whatsapp"
                placeholder="+919876543210"
                {...form.register("whatsappNumber")}
              />
              {form.formState.errors.whatsappNumber ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.whatsappNumber.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-role">Role</Label>
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      if (val === "admin" || val === "member") {
                        field.onChange(val);
                      }
                    }}
                  >
                    <SelectTrigger id="member-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">
                        Member (manage items)
                      </SelectItem>
                      <SelectItem value="admin">Admin (full access)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <Label htmlFor="member-alerts" className="text-sm font-medium">
                  Reminder alerts
                </Label>
                <p className="text-xs text-muted-foreground">
                  Receive expiry reminders for owned and watched items.
                </p>
              </div>
              <Controller
                control={form.control}
                name="hasAlertsEnabled"
                render={({ field }) => (
                  <Switch
                    id="member-alerts"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            {!editingMember || !editingMember.authUserId ? (
              <label className="flex items-center gap-2.5 text-sm">
                <Controller
                  control={form.control}
                  name="sendInvite"
                  render={({ field }) => (
                    <Checkbox
                      checked={Boolean(field.value)}
                      onCheckedChange={(checked) =>
                        field.onChange(Boolean(checked))
                      }
                    />
                  )}
                />
                <span>Pre-register Gmail for Google OAuth sign-in</span>
              </label>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Saving…"
                  : editingMember
                    ? "Save changes"
                    : "Add member"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete member</DialogTitle>
            <DialogDescription>
              Permanently remove{" "}
              <span className="font-medium text-slate-900">
                {deleteTarget?.name}
              </span>{" "}
              from the household? They will be removed from item watchers and
              lose sign-in access. Members who still own items cannot be deleted
              until their items are reassigned or deleted.
            </DialogDescription>
          </DialogHeader>

          {deleteError ? (
            <Alert variant="destructive">
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmDelete}
            >
              {isPending ? "Deleting…" : "Delete member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
