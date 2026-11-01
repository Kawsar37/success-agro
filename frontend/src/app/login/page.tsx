"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import api, { isLocalhostOnRemoteHost } from "@/lib/api";
import { toast } from "sonner";
import { Lock, Phone, ArrowRight, Eye, EyeOff, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const { login, user, isLoading } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingNotice, setLoadingNotice] = useState("");
  const [apiWarning, setApiWarning] = useState<string | null>(null);

  // If already authenticated, redirect immediately
  useEffect(() => {
    if (!isLoading && user) {
      const target =
        user.role === "SalesOfficer"
          ? "/orders"
          : user.role === "DeliveryMan"
          ? "/invoices"
          : "/dashboard";
      window.location.href = target;
    }
  }, [user, isLoading]);

  // Check if deployed without NEXT_PUBLIC_API_URL configured
  useEffect(() => {
    if (isLocalhostOnRemoteHost()) {
      setApiWarning(
        "Notice: Frontend is deployed, but NEXT_PUBLIC_API_URL is pointing to localhost or unset. Please configure NEXT_PUBLIC_API_URL in your hosting platform (e.g. Vercel) to point to your live backend API."
      );
    }
  }, []);

  // Display notice if backend takes longer than 2.5s (e.g. cold start)
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (loading) {
      timer = setTimeout(() => {
        setLoadingNotice("Connecting to server (waking up cloud backend, please wait)...");
      }, 2500);
    } else {
      setLoadingNotice("");
    }
    return () => clearTimeout(timer);
  }, [loading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Please enter your phone number and password");
      return;
    }

    setLoading(true);
    setLoadingNotice("");
    try {
      const res = await api.post("/auth/login", {
        phone: identifier.trim(),
        email: identifier.trim(),
        password,
      });
      if (res.data?.success) {
        toast.success("Welcome back! Login successful");
        login(res.data.data.token, res.data.data.user);
        // Keep loading true so user sees redirecting state
        return;
      }
    } catch (err: any) {
      setLoading(false);
      if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
        toast.error("Connection timed out. The backend server took too long to respond. Please try again.");
      } else if (!err.response) {
        toast.error(
          "Network error: Unable to reach backend server. Please verify your deployment's NEXT_PUBLIC_API_URL and server status."
        );
      } else {
        toast.error(err.response?.data?.message || "Invalid phone number or password");
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-8 sm:py-12 px-3 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-2xl bg-white p-1.5 shadow-md shadow-emerald-950/10 border border-slate-200/90 flex items-center justify-center overflow-hidden">
            <img src="/logo.jpeg" alt="Success Agro Logo" className="w-full h-full object-contain" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          SUCCESS AGRO
        </h2>
        <p className="mt-1 text-center text-sm text-slate-500 font-medium">
          Management ERP System (Bangladesh)
        </p>
      </div>

      <div className="mt-6 sm:mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        {apiWarning && (
          <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">{apiWarning}</div>
          </div>
        )}

        <div className="bg-white py-6 px-5 sm:py-8 sm:px-10 shadow-sm border border-slate-200/80 rounded-2xl">
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Mobile Phone Number
              </label>
              <div className="mt-1 relative rounded-lg">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter Phone Number"
                  className="block w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Password
              </label>
              <div className="mt-1 relative rounded-lg">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Eye className="w-4 h-4 hover:text-slate-600" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors disabled:opacity-50"
            >
              {loading ? (loadingNotice ? "Connecting..." : "Authenticating...") : "Sign in to ERP"}
              <ArrowRight className="w-4 h-4" />
            </button>

            {loadingNotice && (
              <p className="text-xs text-amber-600 text-center animate-pulse font-medium">
                {loadingNotice}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
