"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailIcon, PencilIcon, PlusIcon, UserPlusIcon } from "lucide-react";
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
import {
  memberFormSchema,
  type MemberFormValues,
} from "@/lib/validations/member";
import {
  createMemberAction,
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Manage household members, E.164 WhatsApp numbers, alert opt-ins, and
          invited Gmail accounts.
        </p>
        <Button onClick={openCreateDialog}>
          <PlusIcon />
          Add member
        </Button>
      </div>

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Household members ({members.length})</CardTitle>
          <CardDescription>
            Only invited @gmail.com accounts can sign in with Google. Admins
            manage members and categories.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No members yet. Add your first household member.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Alerts</TableHead>
                  <TableHead>Sign-in</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">
                      {member.name}
                      {member.id === currentMemberId ? (
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          (you)
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {member.email ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {member.whatsappNumber ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          member.role === "admin" ? "default" : "secondary"
                        }
                      >
                        {member.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          member.hasAlertsEnabled ? "outline" : "secondary"
                        }
                      >
                        {member.hasAlertsEnabled ? "Enabled" : "Muted"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {member.authUserId ? (
                        <Badge variant="outline">Active</Badge>
                      ) : member.email ? (
                        <Badge variant="secondary">Invited</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          No login
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {member.email && !member.authUserId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleInvite(member.id)}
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
                        >
                          <PencilIcon />
                          Edit
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
    </div>
  );
}
