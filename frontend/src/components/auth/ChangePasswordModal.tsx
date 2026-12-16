"use client";

import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import api from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const emptyForm: PasswordForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [form, setForm] = useState<PasswordForm>(emptyForm);
  const [showPasswords, setShowPasswords] = useState(false);

  const changePasswordMutation = useMutation({
    mutationFn: async (payload: {
      currentPassword: string;
      newPassword: string;
    }) => {
      const res = await api.post("/auth/change-password", payload);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data?.message || "Password changed successfully");
      setForm(emptyForm);
      setShowPasswords(false);
      onClose();
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "Could not change password");
    },
  });

  const updateField = (field: keyof PasswordForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.currentPassword || !form.newPassword || !form.confirmPassword) {
      toast.error("Please fill in all password fields");
      return;
    }
    if (form.newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      toast.error("New password and confirm password do not match");
      return;
    }
    if (form.newPassword === form.currentPassword) {
      toast.error("New password must be different from the current password");
      return;
    }
    changePasswordMutation.mutate({
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
    });
  };

  const inputClass =
    "w-full px-3 py-2.5 pr-10 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Change Password"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-900 leading-relaxed">
            Choose a strong password with at least 8 characters. You will keep using
            your existing username or phone number to log in.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
            Current Password
          </label>
          <div className="relative">
            <input
              type={showPasswords ? "text" : "password"}
              value={form.currentPassword}
              onChange={(e) => updateField("currentPassword", e.target.value)}
              autoComplete="current-password"
              placeholder="Enter current password"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
            New Password
          </label>
          <div className="relative">
            <input
              type={showPasswords ? "text" : "password"}
              value={form.newPassword}
              onChange={(e) => updateField("newPassword", e.target.value)}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => setShowPasswords((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
            >
              {showPasswords ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
            Confirm New Password
          </label>
          <div className="relative">
            <input
              type={showPasswords ? "text" : "password"}
              value={form.confirmPassword}
              onChange={(e) => updateField("confirmPassword", e.target.value)}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            {changePasswordMutation.isPending ? "Updating..." : "Change Password"}
          </button>
        </div>
      </form>
    </Modal>
  );
};
