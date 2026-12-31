import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/lib/auth";
import { customUpdatePassword } from "@/lib/auth-server";
import { useEffect, useState } from "react";
import { getEnv } from "@/lib/env";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  User,
  Globe,
  CreditCard,
  Key,
  HelpCircle,
  Upload,
  Check,
  Trash2,
  Eye,
  EyeOff,
  Facebook,
  Instagram,
  Twitter,
  Linkedin,
  ExternalLink,
  CheckCircle2,
  FileText,
  MessageCircle,
  Calendar,
  Zap,
  Coins,
  Lock,
  Plus,
  Minus,
  Gift,
  Copy,
  Users,
  DollarSign,
  Wallet,
  Sparkles,
  Tag,
} from "lucide-react";
import { waLink, formatDateIN } from "@/lib/format";

import { SEO } from "@/components/SEO";

type TabId = "basic" | "branding" | "billing" | "referrals" | "access" | "support";

interface SettingsSearch {
  tab?: string;
}

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): SettingsSearch => {
    return {
      tab: typeof search.tab === "string" ? search.tab : undefined,
    };
  },
  head: () => ({
    meta: [{ title: "Settings — PanoPublish" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, session } = useAuth();
  const search = Route.useSearch();

  const validTabs: TabId[] = ["basic", "branding", "billing", "referrals", "access", "support"];

  const getInitialTab = (): TabId => {
    const sTab = search?.tab as TabId | undefined;
    if (sTab && validTabs.includes(sTab)) {
      return sTab;
    }
    if (typeof window !== "undefined") {
      const urlTab = new URLSearchParams(window.location.search).get("tab") as TabId | null;
      if (urlTab && validTabs.includes(urlTab)) {
        return urlTab;
      }
    }
    return "basic";
  };

  const [activeTab, setActiveTab] = useState<TabId>(getInitialTab);

  // Sync tab whenever search param or URL query changes
  useEffect(() => {
    const sTab = search?.tab as TabId | undefined;
    const urlTab =
      typeof window !== "undefined"
        ? (new URLSearchParams(window.location.search).get("tab") as TabId | null)
        : null;
    const targetTab =
      sTab && validTabs.includes(sTab)
        ? sTab
        : urlTab && validTabs.includes(urlTab)
          ? urlTab
          : null;
    if (targetTab) {
      setActiveTab(targetTab);
    }
  }, [search?.tab]);

  // Profile State
  const [profile, setProfile] = useState<any>(null);
  const [latestSub, setLatestSub] = useState<any | null>(null);
  const [userSubscriptions, setUserSubscriptions] = useState<any[]>([]);

  // Basic Form Fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState("US");

  // Password Change Fields
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Branding Form Fields
  const [logoUrl, setLogoUrl] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [twitterUrl, setTwitterUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");

  // Google OAuth Connection
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState("");

  // Referral Program State (strictly admin-assigned partners only)
  const [hasReferralAccess, setHasReferralAccess] = useState(false);
  const [referralCode, setReferralCode] = useState<string>("");
  const [referralsCount, setReferralsCount] = useState<number>(0);
  const [referralCommissions, setReferralCommissions] = useState<any[]>([]);
  const [referralPayouts, setReferralPayouts] = useState<any[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Payout Details Form
  const [payoutUpiId, setPayoutUpiId] = useState("");
  const [payoutAccountName, setPayoutAccountName] = useState("");
  const [payoutBankAccount, setPayoutBankAccount] = useState("");
  const [payoutIfsc, setPayoutIfsc] = useState("");
  const [savingPayout, setSavingPayout] = useState(false);

  // Promo / Coupon State
  const [promoInput, setPromoInput] = useState("");
  const [applyingPromo, setApplyingPromo] = useState(false);

  // Loading States
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = async () => {
    if (!user) return;
    setLoading(true);
    try {
      // 1. Fetch independent data concurrently via Promise.all
      const [profRes, tokenRes, subRes, codeRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("google_tokens")
          .select("id, expires_at, google_email")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("subscriptions")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("referral_codes")
          .select("code, is_active")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .maybeSingle(),
      ]);

      if (profRes.error) throw profRes.error;
      const pData = profRes.data;

      if (pData) {
        setProfile(pData);
        setFirstName(pData.first_name ?? "");
        setLastName(pData.last_name ?? "");
        setCompanyName(pData.company_name ?? "");
        setUsername(pData.username ?? "");
        setPhone(pData.phone ?? "");
        setCountryCode(pData.country_code ?? "US");

        setLogoUrl(pData.logo_url ?? "");
        setWebsiteUrl(pData.website_url ?? "");
        setFacebookUrl(pData.facebook_url ?? "");
        setInstagramUrl(pData.instagram_url ?? "");
        setTwitterUrl(pData.twitter_url ?? "");
        setLinkedinUrl(pData.linkedin_url ?? "");

        if (typeof document !== "undefined") {
          document.documentElement.classList.toggle("dark", !!pData.dark_mode);
        }
      }

      // 2. Process Google token connection
      const tokenData = tokenRes.data;
      setIsGoogleConnected(!!tokenData);
      let gEmail = (tokenData as any)?.google_email;
      if (tokenData && !gEmail) {
        try {
          const { data: validData } = await supabase.functions.invoke("google-oauth", {
            body: { action: "get_valid_token", user_id: user.id },
          });
          if (validData?.google_email) {
            gEmail = validData.google_email;
          }
        } catch (_) {}
      }
      setGoogleEmail(gEmail || user.email || "");

      // 3. Process subscriptions / billing history
      const subData = subRes.data;
      if (subData && subData.length > 0) {
        setUserSubscriptions(subData);
        const activePlanSub = subData.find(
          (s: any) => s.status === "active" && s.plan !== "pay_as_you_go",
        );
        const anyPlanSub = subData.find((s: any) => s.plan !== "pay_as_you_go");
        setLatestSub(activePlanSub || anyPlanSub || subData[0]);
      } else {
        setUserSubscriptions([]);
        setLatestSub(null);
      }

      // 4. Process Referral Partner Status
      try {
        const codeRow = codeRes.data;
        if (codeRow?.code && pData) {
          setHasReferralAccess(true);
          setReferralCode(codeRow.code);
          setPayoutUpiId(pData.payout_upi_id ?? "");
          setPayoutAccountName(pData.payout_account_name ?? "");
          setPayoutBankAccount(pData.payout_bank_account ?? "");
          setPayoutIfsc(pData.payout_ifsc ?? "");

          // Fetch attributions, commissions, and payouts in parallel
          const [attrRes, commRes, payRes] = await Promise.all([
            supabase
              .from("referral_attributions")
              .select("id", { count: "exact", head: true })
              .eq("referrer_user_id", user.id),
            supabase
              .from("referral_commissions")
              .select("*")
              .eq("referrer_user_id", user.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("referral_payouts")
              .select("*")
              .eq("referrer_user_id", user.id)
              .order("paid_at", { ascending: false }),
          ]);

          setReferralsCount(attrRes.count || 0);
          setReferralCommissions(commRes.data || []);
          setReferralPayouts(payRes.data || []);
        } else {
          setHasReferralAccess(false);
          setReferralCode("");
          setReferralsCount(0);
          setReferralCommissions([]);
          setReferralPayouts([]);
        }
      } catch (refErr) {
        console.warn("Could not check referral partner access:", refErr);
        setHasReferralAccess(false);
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to load settings: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [user]);

  useEffect(() => {
    if (!loading && !hasReferralAccess && activeTab === "referrals") {
      setActiveTab("basic");
    }
  }, [loading, hasReferralAccess, activeTab]);

  const saveBasic = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        email: user.email,
        first_name: firstName,
        last_name: lastName,
        company_name: companyName,
        username: username,
        phone: phone,
        country_code: countryCode,
        name: `${firstName} ${lastName}`.trim() || companyName || user.email?.split("@")[0],
      } as any);

      if (error) throw error;
      toast.success("Account settings updated successfully!");
      loadProfile();
    } catch (err: any) {
      toast.error("Failed to update profile: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      toast.error("Please enter a new password");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setUpdatingPassword(true);
    try {
      if (!session?.access_token) {
        throw new Error("No active session token found");
      }
      const res = await customUpdatePassword({
        data: {
          token: session.access_token,
          password,
        },
      });
      if (res?.error) throw new Error(res.error.message);
      toast.success("Password changed successfully!");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
    } catch (err: any) {
      toast.error("Failed to update password: " + err.message);
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploadingLogo(true);
    try {
      const path = `${user.id}/profile-logos/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from("tour-photos").upload(path, file, {
        contentType: file.type || "image/png",
      });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from("tour-photos").getPublicUrl(path);
      const newLogoUrl = pub.publicUrl;

      // Update locally
      setLogoUrl(newLogoUrl);

      // Save directly to profiles table
      const { error: dbErr } = await supabase.from("profiles").upsert({
        id: user.id,
        email: user.email,
        logo_url: newLogoUrl,
      } as any);
      if (dbErr) throw dbErr;

      toast.success("Company logo uploaded successfully!");
      await loadProfile();
    } catch (err: any) {
      toast.error("Failed to upload company logo: " + err.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const removeLogo = async () => {
    if (!user || !window.confirm("Are you sure you want to remove your company logo?")) return;
    try {
      setLogoUrl("");
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        email: user.email,
        logo_url: null,
      } as any);
      if (error) throw error;
      toast.success("Company logo removed");
      await loadProfile();
    } catch (err: any) {
      toast.error("Failed to remove logo: " + err.message);
    }
  };

  const saveBranding = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        email: user.email,
        website_url: websiteUrl,
        facebook_url: facebookUrl,
        instagram_url: instagramUrl,
        twitter_url: twitterUrl,
        linkedin_url: linkedinUrl,
      } as any);

      if (error) throw error;
      toast.success("Branding links saved successfully!");
      loadProfile();
    } catch (err: any) {
      toast.error("Failed to save branding: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleDark = async (val: boolean) => {
    if (!user) return;
    document.documentElement.classList.toggle("dark", val);
    setProfile((p: any) => (p ? { ...p, dark_mode: val } : p));
    await supabase.from("profiles").upsert({
      id: user.id,
      email: user.email,
      dark_mode: val,
    } as any);
  };

  const connectGoogle = async () => {
    try {
      sessionStorage.setItem("google_oauth_return_to", "/settings");
      const redirectUri = window.location.origin + "/auth/google/callback";
      const { data, error } = await supabase.functions.invoke("google-oauth", {
        body: { action: "get_auth_url", redirect_uri: redirectUri },
      });
      if (!error && data?.authUrl) {
        window.location.href = data.authUrl;
        return;
      }
      const clientId = getEnv("VITE_GOOGLE_CLIENT_ID");
      if (!clientId) throw new Error("Missing VITE_GOOGLE_CLIENT_ID in environment variables.");
      const scope = encodeURIComponent(
        "https://www.googleapis.com/auth/streetviewpublish https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
      );
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&access_type=offline&prompt=select_account%20consent&include_granted_scopes=true`;
      window.location.href = authUrl;
    } catch (e: any) {
      toast.error("Failed to start Google connection: " + e.message);
    }
  };

  const revokeGoogleAccess = async () => {
    if (!user) return;
    if (
      !window.confirm(
        "Are you sure you want to revoke Google Street View access? You will not be able to publish new scenes until you reconnect.",
      )
    )
      return;
    try {
      const { error } = await supabase.from("google_tokens").delete().eq("user_id", user.id);
      if (error) throw error;
      setIsGoogleConnected(false);
      toast.success("Google connection access revoked successfully.");
    } catch (err: any) {
      toast.error("Failed to revoke access: " + err.message);
    }
  };

  // Lazy-load Razorpay checkout script only when user initiates a payment
  const loadRazorpayScript = (): Promise<void> => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) return resolve();
      const existing = document.querySelector('script[src*="checkout.razorpay.com"]');
      if (existing) {
        existing.addEventListener("load", () => resolve());
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      document.body.appendChild(script);
    });
  };

  const applyPromoCode = async () => {
    if (!promoInput.trim()) {
      toast.error("Please enter a coupon code");
      return;
    }
    const cleanCode = promoInput.trim().toUpperCase();
    if (cleanCode !== "TSRHELP") {
      toast.error("Invalid coupon code");
      return;
    }
    setApplyingPromo(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ applied_promo: "TSRHELP" })
        .eq("id", user?.id);

      if (error) throw error;
      toast.success("Coupon TSRHELP applied! Flat ₹150 OFF on your first month of Basic.");
      setPromoInput("");
      await loadProfile();
    } catch (err: any) {
      toast.error(err.message || "Failed to apply coupon");
    } finally {
      setApplyingPromo(false);
    }
  };

  const triggerRazorpaySimulate = async (planName: string) => {
    const planNameLower = planName.toLowerCase();
    const tid = toast.loading(`Initializing subscription for ${planName} plan...`);

    try {
      // 1. Call Edge Function to create Razorpay Subscription
      const { data, error } = await supabase.functions.invoke("razorpay", {
        body: {
          action: "create_subscription",
          plan_name: planNameLower,
          email: user?.email,
          user_id: user?.id,
        },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Failed to initialize subscription");

      toast.dismiss(tid);

      // 2. Lazily load Razorpay script then open Checkout modal
      await loadRazorpayScript();
      const keyId = getEnv("VITE_RAZORPAY_KEY_ID") || "";

      const isOfferApplied = !!data.offer_applied;
      const descText = isOfferApplied
        ? `${planName} Tier - 1st Mo ₹${data.first_month_amount} (TSRHELP ₹${data.discount_amount} OFF), then ₹${data.regular_amount || 499}/mo autopay`
        : `${planName} Tier Monthly Subscription`;

      const options = {
        key: keyId,
        subscription_id: data.subscription_id,
        name: "PanoPublish",
        description: descText,
        image: logoUrl || undefined,
        handler: async function (response: any) {
          const verifyId = toast.loading("Verifying payment transaction signature...");
          try {
            // 3. Call Edge Function to verify payment signature and activate plan
            const { data: verifyData, error: verifyError } = await supabase.functions.invoke(
              "razorpay",
              {
                body: {
                  action: "verify_subscription",
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_subscription_id: response.razorpay_subscription_id || data.subscription_id,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_signature: response.razorpay_signature,
                  plan_name: planNameLower,
                  user_id: user?.id,
                },
              },
            );

            if (verifyError) throw verifyError;
            if (!verifyData?.success)
              throw new Error(verifyData?.error || "Signature verification failed");

            const successMsg = isOfferApplied
              ? `Welcome to the ${planName} plan! TSRHELP applied: ₹349 paid for 1st month. Next cycles ₹499/mo autopay.`
              : `Welcome to the ${planName} plan! Subscription activated successfully.`;

            toast.success(successMsg, {
              id: verifyId,
            });
            loadProfile();
          } catch (err: any) {
            console.error("Verification failed:", err);
            toast.error("Payment verification failed: " + err.message, { id: verifyId });
          }
        },
        prefill: {
          name: `${firstName} ${lastName}`.trim(),
          email: user?.email,
          contact: phone || undefined,
        },
        notes: {
          user_id: user?.id,
          plan: planNameLower,
        },
        theme: {
          color: "#0277bd",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      console.error("Razorpay subscription failed:", err);
      toast.error("Subscription checkout failed: " + err.message, { id: tid });
    }
  };

  const [paygCredits, setPaygCredits] = useState<number>(2);
  const [buyingCredits, setBuyingCredits] = useState<boolean>(false);

  const triggerPayAsYouGo = async (creditsCount: number) => {
    if (!user) return;
    if (profile?.plan === "trial") {
      toast.error(
        "Pay as you go extra credits are exclusive to active paid subscribers. Please upgrade to a paid plan first.",
      );
      return;
    }
    const count = Math.max(1, Math.round(Number(creditsCount) || 1));

    setBuyingCredits(true);
    const tid = toast.loading(
      `Initializing checkout for ${count} extra credit${count > 1 ? "s" : ""} (₹${count * 100})...`,
    );

    try {
      // 1. Call Edge Function to create Razorpay Order
      const { data, error } = await supabase.functions.invoke("razorpay", {
        body: {
          action: "create_order",
          credits_count: count,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (!data?.success || !data.order_id) {
        throw new Error(data?.error || "Failed to initialize credit purchase order");
      }

      toast.dismiss(tid);

      // 2. Lazily load Razorpay script then open Checkout modal
      await loadRazorpayScript();
      const keyId = getEnv("VITE_RAZORPAY_KEY_ID") || "";

      const options = {
        key: keyId,
        amount: data.amount,
        currency: "INR",
        order_id: data.order_id,
        name: "PanoPublish",
        description: `${count} Extra Tour Credit${count > 1 ? "s" : ""} (Pay As You Go)`,
        image: logoUrl || undefined,
        handler: async function (response: any) {
          const verifyId = toast.loading("Verifying payment transaction signature...");
          try {
            // 3. Call Edge Function to verify payment signature and add credits
            const { data: verifyData, error: verifyError } = await supabase.functions.invoke(
              "razorpay",
              {
                body: {
                  action: "verify_order_payment",
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  credits_count: count,
                  user_id: user.id,
                },
              },
            );

            if (verifyError) throw verifyError;
            if (!verifyData?.success) {
              throw new Error(verifyData?.error || "Signature verification failed");
            }

            toast.success(
              `Successfully added ${count} extra tour credit${count > 1 ? "s" : ""}! Your new allowance is ready.`,
              {
                id: verifyId,
              },
            );
            await loadProfile();
          } catch (err: any) {
            console.error("Verification failed:", err);
            toast.error("Payment verification failed: " + err.message, { id: verifyId });
          } finally {
            setBuyingCredits(false);
          }
        },
        modal: {
          ondismiss: function () {
            setBuyingCredits(false);
          },
        },
        prefill: {
          name: `${firstName} ${lastName}`.trim(),
          email: user?.email,
          contact: phone || undefined,
        },
        notes: {
          user_id: user.id,
          type: "pay_as_you_go",
          credits_count: count,
        },
        theme: {
          color: "#0277bd",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      console.error("Razorpay credit purchase failed:", err);
      toast.error("Credit purchase failed: " + err.message, { id: tid });
      setBuyingCredits(false);
    }
  };

  const cancelSubscription = async () => {
    if (
      !window.confirm(
        "Are you sure you want to cancel your current subscription? Recurring billing will be stopped in Razorpay, and you will retain access to your plan benefits until the end of your current billing period.",
      )
    )
      return;
    const tid = toast.loading("Processing cancellation with Razorpay...");
    try {
      const { data, error } = await supabase.functions.invoke("razorpay", {
        body: {
          action: "cancel_subscription",
          user_id: user?.id,
          cancel_at_cycle_end: true,
        },
      });

      if (error || (data && !data.success)) {
        throw new Error(error?.message || data?.error || "Failed to cancel subscription");
      }

      toast.success(
        data?.message || "Subscription cancelled successfully. Recurring billing has stopped.",
        { id: tid },
      );
      loadProfile();
    } catch (err: any) {
      toast.error("Failed to cancel subscription: " + err.message, { id: tid });
    }
  };

  const copyReferralCode = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    toast.success(`Referral code "${referralCode}" copied!`);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyReferralLink = () => {
    if (!referralCode) return;
    const url = `${typeof window !== "undefined" ? window.location.origin : "https://panopublish.com"}/signup?ref=${referralCode}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success("Referral signup link copied!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSavePayoutDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingPayout(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          payout_upi_id: payoutUpiId.trim(),
          payout_account_name: payoutAccountName.trim(),
          payout_bank_account: payoutBankAccount.trim(),
          payout_ifsc: payoutIfsc.trim().toUpperCase(),
        })
        .eq("id", user.id);

      if (error) throw error;
      toast.success("Payout details saved successfully!");
    } catch (err: any) {
      toast.error("Failed to save payout details: " + err.message);
    } finally {
      setSavingPayout(false);
    }
  };

  const sidebarTabs = [
    { id: "basic", label: "Basic", icon: User },
    { id: "branding", label: "Branding", icon: Globe },
    { id: "billing", label: "Billing", icon: CreditCard },
    ...(hasReferralAccess ? [{ id: "referrals", label: "Referrals", icon: Gift }] : []),
    { id: "access", label: "Access", icon: Key },
    { id: "support", label: "Support", icon: HelpCircle },
  ];

  return (
    <AppShell
      title="Settings"
      breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Settings" }]}
    >
      <SEO
        title="Settings"
        description="Configure your profile, company branding, and subscription details."
        noIndex={true}
      />
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-6 min-h-[600px] pb-12">
        {/* Left Navigation Sidebar */}
        <div className="w-full md:w-64 bg-slate-50 border rounded-2xl p-4 flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-x-visible shrink-0 shadow-sm h-fit">
          <div className="hidden md:block text-xs font-bold text-gray-400 uppercase tracking-widest px-3 mb-2">
            Settings Menu
          </div>
          {sidebarTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  const newTab = tab.id as TabId;
                  setActiveTab(newTab);
                  if (typeof window !== "undefined") {
                    const url = new URL(window.location.href);
                    url.searchParams.set("tab", newTab);
                    window.history.replaceState({}, "", url.toString());
                  }
                }}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-[#0277bd] text-white shadow-md shadow-[#0277bd]/20 scale-102"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Tab Content Container */}
        <div className="flex-1 bg-white border rounded-2xl shadow-sm p-6 md:p-8 min-h-[500px]">
          {loading ? (
            <div className="h-full flex flex-col justify-center items-center py-20 space-y-3">
              <div className="w-10 h-10 border-4 border-t-transparent border-[#0277bd] rounded-full animate-spin" />
              <span className="text-sm font-semibold text-gray-500">Loading settings...</span>
            </div>
          ) : (
            <div className="space-y-6 animate-fade-in">
              {/* TABS 1: BASIC TAB */}
              {activeTab === "basic" && (
                <div className="grid md:grid-cols-3 gap-8">
                  {/* Left Form (2 Columns) */}
                  <div className="md:col-span-2 space-y-6">
                    <div>
                      <h2 className="text-xl font-bold text-gray-800">Basic Account Details</h2>
                      <p className="text-xs text-gray-400 mt-1">
                        Review and manage the details provided during signup.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">First Name</Label>
                        <Input
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="e.g. Prashantkumar"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">Last Name</Label>
                        <Input
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="e.g. Yadav"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">Username</Label>
                        <Input
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="e.g. vista360digital"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">
                          Account / Business Name
                        </Label>
                        <Input
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="e.g. Vista360 Digital"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-gray-500">
                        Email Address (Read-only)
                      </Label>
                      <Input
                        value={user?.email ?? ""}
                        disabled
                        className="bg-gray-50 cursor-not-allowed text-gray-500 font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-gray-500">Dial-in Phone Info</Label>
                      <div className="flex gap-2">
                        <select
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className="border rounded-md px-3 py-2 bg-background font-medium text-sm focus:ring-1 focus:ring-[#0277bd]"
                        >
                          <option value="IN">IN (+91)</option>
                          <option value="US">US (+1)</option>
                          <option value="GB">GB (+44)</option>
                          <option value="AE">AE (+971)</option>
                          <option value="AU">AU (+61)</option>
                        </select>
                        <Input
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Phone Number"
                          className="flex-1"
                        />
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        onClick={saveBasic}
                        disabled={saving}
                        className="bg-[#0277bd] hover:bg-[#0266a1] text-white px-6 font-bold shadow-md"
                      >
                        {saving ? "Saving Changes..." : "Save Account Settings"}
                      </Button>
                    </div>

                    {/* Change Password Panel */}
                    <div className="border-t pt-6 mt-8 space-y-4">
                      <div>
                        <h3 className="text-base font-bold text-gray-800">Change Password</h3>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Keep your account secure by resetting your password here.
                        </p>
                      </div>

                      <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-500">New Password</Label>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Minimum 6 characters"
                              className="pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4.5 w-4.5" />
                              ) : (
                                <Eye className="h-4.5 w-4.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-500">
                            Confirm New Password
                          </Label>
                          <Input
                            type={showPassword ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Retype password"
                          />
                        </div>

                        <Button
                          type="submit"
                          disabled={updatingPassword}
                          variant="outline"
                          className="border-gray-300 hover:bg-gray-50 font-bold"
                        >
                          {updatingPassword ? "Updating Password..." : "Update Password"}
                        </Button>
                      </form>
                    </div>
                  </div>

                  {/* Profile Logo Avatar preview on the Right */}
                  <div className="flex flex-col items-center border-l pl-8 space-y-6">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                      Company Logo / Avatar
                    </span>
                    <div className="relative group w-44 h-44 rounded-full overflow-hidden border-[6px] border-black shadow-lg flex items-center justify-center bg-gray-50 transition-transform duration-300 hover:scale-105">
                      {logoUrl ? (
                        <>
                          <img
                            src={logoUrl}
                            alt="Logo preview"
                            className="w-full h-full object-cover"
                          />
                          <button
                            onClick={removeLogo}
                            className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                            title="Remove logo"
                          >
                            <Trash2 className="h-6 w-6 text-red-400" />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-gray-300 select-none">
                          <User className="h-16 w-16" />
                          <span className="text-[10px] font-bold mt-1 text-gray-400">NO LOGO</span>
                        </div>
                      )}
                    </div>

                    <label className="bg-slate-50 border border-dashed border-gray-300 rounded-xl px-4 py-3 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100 hover:border-gray-400 transition-all text-center w-full max-w-[200px]">
                      <Upload className="h-5 w-5 text-gray-400 mb-1" />
                      <span className="text-[11px] font-semibold text-gray-600">
                        {uploadingLogo ? "Uploading..." : "Upload Logo"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingLogo}
                        onChange={handleLogoUpload}
                      />
                    </label>

                    <div className="w-full space-y-4 pt-4 border-t">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500 font-semibold">Preferences</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-gray-700">Dark Mode Theme</div>
                          <div className="text-[10px] text-gray-400">
                            Dim application UI interface.
                          </div>
                        </div>
                        <Switch checked={!!profile?.dark_mode} onCheckedChange={toggleDark} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TABS 2: BRANDING TAB */}
              {activeTab === "branding" && (
                <div className="space-y-6 max-w-3xl">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800">Branding & Profiles</h2>
                    <p className="text-xs text-gray-400 mt-1">
                      Configure company profiles, logo, and links for virtual tour embedding.
                    </p>
                  </div>

                  {/* Logo block */}
                  <div className="bg-slate-50 border p-5 rounded-2xl flex flex-col sm:flex-row gap-5 items-center">
                    <div className="relative w-24 h-24 rounded-full overflow-hidden border-4 border-black bg-white flex-shrink-0 flex items-center justify-center shadow-md">
                      {logoUrl ? (
                        <img src={logoUrl} alt="Logo" className="w-full h-full object-cover" />
                      ) : (
                        <Globe className="h-8 w-8 text-gray-300" />
                      )}
                    </div>
                    <div className="space-y-2 text-center sm:text-left flex-1">
                      <h3 className="text-sm font-bold text-gray-700">Company Identity Logo</h3>
                      <p className="text-[11px] text-gray-400">
                        This logo will represent your company across virtual tours, watermarks,
                        custom embedding portals, and business emails.
                      </p>
                      <div className="flex justify-center sm:justify-start gap-2 pt-1">
                        <label className="bg-white border rounded px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer shadow-sm">
                          {uploadingLogo ? "Uploading..." : "Change Logo"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleLogoUpload}
                            disabled={uploadingLogo}
                          />
                        </label>
                        {logoUrl && (
                          <button
                            onClick={removeLogo}
                            className="border border-red-200 text-red-600 hover:bg-red-50 rounded px-3 py-1.5 text-xs font-bold shadow-sm"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Branding form */}
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-gray-500">
                        Business / Portfolio Website URL
                      </Label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          value={websiteUrl}
                          onChange={(e) => setWebsiteUrl(e.target.value)}
                          placeholder="e.g. https://www.panopublish.com"
                          className="pl-9"
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">Facebook URL</Label>
                        <div className="relative">
                          <Facebook className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1877f2]" />
                          <Input
                            value={facebookUrl}
                            onChange={(e) => setFacebookUrl(e.target.value)}
                            placeholder="e.g. https://facebook.com/vista360"
                            className="pl-9"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">Instagram URL</Label>
                        <div className="relative">
                          <Instagram className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#e1306c]" />
                          <Input
                            value={instagramUrl}
                            onChange={(e) => setInstagramUrl(e.target.value)}
                            placeholder="e.g. https://instagram.com/vista360"
                            className="pl-9"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">Twitter / X URL</Label>
                        <div className="relative">
                          <Twitter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-black" />
                          <Input
                            value={twitterUrl}
                            onChange={(e) => setTwitterUrl(e.target.value)}
                            placeholder="e.g. https://x.com/vista360"
                            className="pl-9"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-500">
                          LinkedIn Company URL
                        </Label>
                        <div className="relative">
                          <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#0077b5]" />
                          <Input
                            value={linkedinUrl}
                            onChange={(e) => setLinkedinUrl(e.target.value)}
                            placeholder="e.g. https://linkedin.com/company/vista360"
                            className="pl-9"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Button
                      onClick={saveBranding}
                      disabled={saving}
                      className="bg-[#0277bd] hover:bg-[#0266a1] text-white px-6 font-bold shadow-md"
                    >
                      {saving ? "Saving Branding..." : "Save Branding Links"}
                    </Button>
                  </div>
                </div>
              )}

              {/* TABS 3: BILLING TAB */}
              {activeTab === "billing" &&
                (() => {
                  const getRenewalDate = () => {
                    if (latestSub?.end_date) {
                      return formatDateIN(latestSub.end_date);
                    }
                    if (latestSub?.start_date) {
                      const start = new Date(latestSub.start_date);
                      start.setMonth(start.getMonth() + 1);
                      return formatDateIN(start);
                    }
                    if (latestSub?.created_at) {
                      const start = new Date(latestSub.created_at);
                      start.setMonth(start.getMonth() + 1);
                      return formatDateIN(start);
                    }
                    if (profile?.created_at) {
                      const created = new Date(profile.created_at);
                      const now = new Date();
                      const nextCycle = new Date(created);
                      while (nextCycle.getTime() <= now.getTime()) {
                        nextCycle.setMonth(nextCycle.getMonth() + 1);
                      }
                      return formatDateIN(nextCycle);
                    }
                    const d = new Date();
                    d.setMonth(d.getMonth() + 1);
                    return formatDateIN(d);
                  };

                  const isSubCancelled =
                    latestSub?.status === "cancelled" ||
                    (profile?.plan !== "trial" &&
                      latestSub?.end_date &&
                      new Date(latestSub.end_date).getTime() < Date.now());

                  return (
                    <div className="space-y-8">
                      <div>
                        <h2 className="text-xl font-bold text-gray-800">Billing & Subscription</h2>
                        <p className="text-xs text-gray-400 mt-1">
                          Manage your active plans, billing history, invoicing details, and upgrade
                          securely.
                        </p>
                      </div>

                      {/* Current plan status board */}
                      <div
                        className={`border rounded-2xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all ${
                          isSubCancelled
                            ? "bg-amber-50/40 border-amber-200"
                            : "bg-[#f0f9ff] border-blue-100"
                        }`}
                      >
                        <div>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-widest block mb-1 ${
                              isSubCancelled ? "text-amber-600" : "text-blue-500"
                            }`}
                          >
                            {isSubCancelled ? "Subscription Status" : "Active Plan"}
                          </span>
                          <div
                            className={`text-2xl font-extrabold capitalize flex items-center gap-2 ${
                              isSubCancelled ? "text-slate-800" : "text-blue-900"
                            }`}
                          >
                            {profile?.plan ?? "trial"} Tier
                            {isSubCancelled ? (
                              <span className="text-xs bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full border border-amber-200 font-bold">
                                Subscription Cancelled
                              </span>
                            ) : (
                              <span className="text-xs bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full border border-blue-200 font-bold">
                                Active
                              </span>
                            )}
                          </div>
                          {profile?.plan === "trial" ? (
                            <p className="text-xs text-blue-600 mt-1">
                              Free Trial (1 tour, 15 photos max){" "}
                              {profile?.trial_ends_at ? (
                                <>
                                  ends on <strong>{formatDateIN(profile.trial_ends_at)}</strong>
                                </>
                              ) : (
                                <>valid for 7 days from signup</>
                              )}
                            </p>
                          ) : isSubCancelled ? (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-medium mt-1.5">
                              <span className="flex items-center gap-1 text-amber-800 font-semibold">
                                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                                Cancelled — Access ended: <strong>{getRenewalDate()}</strong>
                              </span>
                              <span>•</span>
                              <span className="text-amber-700 font-medium">
                                Will not auto-renew
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-blue-700 font-medium mt-1.5">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-blue-500" />
                                Next Renewal Date: <strong>{getRenewalDate()}</strong>
                              </span>
                              <span>•</span>
                              <span>Auto-renews monthly</span>
                            </div>
                          )}
                        </div>
                        {profile?.plan !== "trial" && (
                          <div className="flex flex-col sm:items-end gap-1.5 w-full sm:w-auto">
                            {isSubCancelled ? (
                              <>
                                <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-amber-100/80 text-amber-800 border border-amber-300 text-xs font-bold">
                                  Cancelled (No Active Debits)
                                </span>
                                <span className="text-[11px] text-slate-500 font-medium">
                                  Ended on:{" "}
                                  <strong className="text-slate-800 font-bold">
                                    {getRenewalDate()}
                                  </strong>
                                </span>
                              </>
                            ) : (
                              <>
                                <Button
                                  variant="outline"
                                  onClick={cancelSubscription}
                                  className="border-red-200 hover:bg-red-50 text-red-600 hover:text-red-700 font-bold w-full sm:w-auto cursor-pointer"
                                >
                                  Cancel Subscription
                                </Button>
                                <span className="text-[11px] text-slate-500 font-medium">
                                  Renews / Expires on:{" "}
                                  <strong className="text-slate-800 font-bold">
                                    {getRenewalDate()}
                                  </strong>
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Promo Code & Discount Status */}
                      {profile?.applied_promo === "TSRHELP" && !profile?.promo_discount_redeemed ? (
                        <div className="bg-emerald-50/90 border border-emerald-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700 shrink-0 mt-0.5">
                              <Sparkles className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="font-bold text-emerald-900 text-sm flex items-center gap-2">
                                Coupon TSRHELP Active!
                                <span className="text-[10px] bg-emerald-200/80 text-emerald-800 font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                                  ₹150 OFF Applied
                                </span>
                              </div>
                              <p className="text-xs text-emerald-700 mt-0.5 leading-relaxed">
                                Your 1st month of Basic is discounted to <strong>₹349</strong> (save
                                ₹150). AutoPay will recur at ₹499/mo starting month 2.
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : !profile?.promo_discount_redeemed && profile?.plan === "trial" ? (
                        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <Tag className="h-4 w-4 text-slate-500 shrink-0" />
                            <span className="text-xs font-semibold text-slate-700">
                              Have a promo or coupon code?
                            </span>
                          </div>
                          <div className="flex items-center gap-2 max-w-sm w-full sm:w-auto">
                            <Input
                              value={promoInput}
                              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                              className="h-8.5 text-xs uppercase font-mono bg-white"
                            />
                            <Button
                              size="sm"
                              onClick={applyPromoCode}
                              disabled={applyingPromo || !promoInput.trim()}
                              className="h-8.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3"
                            >
                              {applyingPromo ? "Applying..." : "Apply"}
                            </Button>
                          </div>
                        </div>
                      ) : null}

                      {/* Razorpay Plans Grid */}
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                          Available Subscription Upgrades
                        </h3>
                        <div className="grid md:grid-cols-3 gap-5">
                          {/* Basic Plan card */}
                          <div
                            className={`border rounded-2xl p-5 flex flex-col justify-between transition-all relative ${
                              profile?.plan === "basic"
                                ? "border-[#0277bd] bg-blue-50/10 shadow-md ring-2 ring-[#0277bd]/20 scale-102"
                                : profile?.applied_promo === "TSRHELP" &&
                                    !profile?.promo_discount_redeemed
                                  ? "border-emerald-500 shadow-md bg-emerald-50/5 ring-2 ring-emerald-500/20"
                                  : "hover:border-gray-300"
                            }`}
                          >
                            {profile?.applied_promo === "TSRHELP" &&
                              !profile?.promo_discount_redeemed && (
                                <div className="absolute top-[-11px] right-4 bg-emerald-600 text-white text-[9px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full shadow flex items-center gap-1">
                                  <Sparkles className="h-3 w-3" />
                                  ₹150 OFF APPLIED
                                </div>
                              )}
                            <div className="space-y-2">
                              <div className="text-base font-extrabold text-gray-800">
                                Basic Tier
                              </div>
                              <p className="text-[11px] text-gray-400 leading-snug">
                                Perfect for single agency builders or small virtual tour creators.
                              </p>
                              {profile?.applied_promo === "TSRHELP" &&
                              !profile?.promo_discount_redeemed ? (
                                <div className="pt-2">
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-2xl font-black text-emerald-600">
                                      ₹349
                                    </span>
                                    <span className="text-sm text-gray-400 line-through">₹499</span>
                                    <span className="text-[10px] text-emerald-800 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">
                                      1st mo
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-gray-400 font-medium mt-0.5">
                                    Renews at ₹499/mo autopay onwards
                                  </div>
                                </div>
                              ) : (
                                <div className="pt-2 text-2xl font-black text-gray-900 flex items-baseline gap-0.5">
                                  ₹499<span className="text-xs text-gray-400 font-bold">/mo</span>
                                </div>
                              )}
                              <ul className="text-xs text-gray-500 space-y-1.5 pt-2 border-t font-medium">
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> 1 user
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> 5 tours
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> 30
                                  photos per tour
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> Direct
                                  Street View Publish
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> Email
                                  support
                                </li>
                              </ul>
                            </div>
                            <Button
                              onClick={() => triggerRazorpaySimulate("Basic")}
                              disabled={profile?.plan === "basic" && !isSubCancelled}
                              className={`w-full mt-5 font-bold ${
                                profile?.plan === "basic" && !isSubCancelled
                                  ? "bg-gray-100 text-gray-400 cursor-default hover:bg-gray-100"
                                  : profile?.applied_promo === "TSRHELP" &&
                                      !profile?.promo_discount_redeemed
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer"
                                    : "bg-[#0277bd] hover:bg-[#0266a1] text-white shadow-md"
                              }`}
                            >
                              {profile?.plan === "basic" && !isSubCancelled
                                ? "Current Plan"
                                : profile?.applied_promo === "TSRHELP" &&
                                    !profile?.promo_discount_redeemed
                                  ? "Subscribe at ₹349 (1st Month)"
                                  : "Select Basic"}
                            </Button>
                          </div>

                          {/* Pro Plan card (Most Popular) */}
                          <div
                            className={`border-2 rounded-2xl p-5 flex flex-col justify-between transition-all relative ${
                              profile?.plan === "pro"
                                ? "border-[#8bc34a] bg-green-50/10 shadow-md ring-2 ring-[#8bc34a]/20 scale-102"
                                : "border-blue-500 shadow-sm hover:scale-102 hover:shadow-md"
                            }`}
                          >
                            <div className="absolute top-[-11px] right-4 bg-blue-500 text-white text-[9px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full shadow">
                              MOST POPULAR
                            </div>
                            <div className="space-y-2">
                              <div className="text-base font-extrabold text-gray-800 flex items-center gap-1">
                                Pro Tier
                                {profile?.plan === "pro" && (
                                  <CheckCircle2 className="h-4.5 w-4.5 text-[#8bc34a]" />
                                )}
                              </div>
                              <p className="text-[11px] text-gray-400 leading-snug">
                                Designed for professional photographers and virtual tour agencies.
                              </p>
                              <div className="pt-2 text-2xl font-black text-gray-900 flex items-baseline gap-0.5">
                                ₹1,499<span className="text-xs text-gray-400 font-bold">/mo</span>
                              </div>
                              <ul className="text-xs text-gray-500 space-y-1.5 pt-2 border-t font-medium">
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> 3 users
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> 20 tours
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> 200
                                  photos per tour
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> Custom
                                  Tours & 1-Click Convert
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> Nadir
                                  Branding & Blurs
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-[#8bc34a] shrink-0" /> WhatsApp
                                  support
                                </li>
                              </ul>
                            </div>
                            <Button
                              onClick={() => triggerRazorpaySimulate("Pro")}
                              disabled={profile?.plan === "pro" && !isSubCancelled}
                              className={`w-full mt-5 font-bold ${
                                profile?.plan === "pro" && !isSubCancelled
                                  ? "bg-gray-100 text-gray-400 cursor-default hover:bg-gray-100"
                                  : "bg-blue-500 hover:bg-blue-600 text-white shadow-md"
                              }`}
                            >
                              {profile?.plan === "pro" && !isSubCancelled
                                ? "Current Plan"
                                : "Select Pro Upgrade"}
                            </Button>
                          </div>

                          {/* Agency Plan card */}
                          <div
                            className={`border rounded-2xl p-5 flex flex-col justify-between transition-all relative ${
                              profile?.plan === "agency"
                                ? "border-[#0277bd] bg-blue-50/10 shadow-md ring-2 ring-[#0277bd]/20 scale-102"
                                : "hover:border-gray-300"
                            }`}
                          >
                            <div className="space-y-2">
                              <div className="text-base font-extrabold text-gray-800">
                                Agency Tier
                              </div>
                              <p className="text-[11px] text-gray-400 leading-snug">
                                Enterprise volume publishing. 50 tours, 10 team seats, and
                                white-labeling.
                              </p>
                              <div className="pt-2 text-2xl font-black text-gray-900 flex items-baseline gap-0.5">
                                ₹2,999<span className="text-xs text-gray-400 font-bold">/mo</span>
                              </div>
                              <ul className="text-xs text-gray-500 space-y-1.5 pt-2 border-t font-medium">
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> 10 team
                                  users
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> 50 tours
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" />{" "}
                                  Unlimited photos
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> All Pro
                                  Features + Custom Tours
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" /> White
                                  label option
                                </li>
                                <li className="flex items-center gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-green-500 shrink-0" />{" "}
                                  Dedicated support
                                </li>
                              </ul>
                            </div>
                            <Button
                              onClick={() => triggerRazorpaySimulate("Agency")}
                              disabled={profile?.plan === "agency" && !isSubCancelled}
                              className={`w-full mt-5 font-bold ${
                                profile?.plan === "agency" && !isSubCancelled
                                  ? "bg-gray-100 text-gray-400 cursor-default hover:bg-gray-100"
                                  : "bg-[#0277bd] hover:bg-[#0266a1] text-white shadow-md"
                              }`}
                            >
                              {profile?.plan === "agency" && !isSubCancelled
                                ? "Current Plan"
                                : isSubCancelled && profile?.plan === "agency"
                                  ? "Reactivate Agency"
                                  : "Select Agency"}
                            </Button>
                          </div>
                        </div>

                        {/* Pay As You Go — Extra Tour Credits Section */}
                        {(() => {
                          const basePlanLimits: Record<string, number> = {
                            basic: 5,
                            pro: 20,
                            agency: 50,
                          };
                          const isPaidSubscriber = profile?.plan && profile.plan !== "trial";
                          const userBaseLimit = isPaidSubscriber
                            ? (basePlanLimits[profile.plan] ?? 5)
                            : 0;
                          const currentCapacity = Math.max(profile?.credits ?? 0, userBaseLimit);
                          const currentExtraCredits = Math.max(
                            0,
                            (profile?.credits ?? 0) - userBaseLimit,
                          );
                          const newCapacity = currentCapacity + paygCredits;

                          return (
                            <div className="pt-6 border-t space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-amber-200">
                                      <Zap className="h-3 w-3 fill-amber-500 text-amber-500" /> Pay
                                      As You Go
                                    </span>
                                    <h3 className="text-base font-extrabold text-gray-800">
                                      Buy Extra Tour Credits
                                    </h3>
                                  </div>
                                  <p className="text-xs text-gray-500">
                                    Need to publish extra tours this month without upgrading your
                                    plan? Top up on-demand at{" "}
                                    <strong className="text-gray-800 font-bold">₹100 INR</strong>{" "}
                                    per tour credit.
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs font-bold text-gray-400 block">
                                    Pricing
                                  </span>
                                  <span className="text-lg font-black text-gray-900">₹100</span>
                                  <span className="text-xs text-gray-400 font-bold"> / tour</span>
                                </div>
                              </div>

                              {!isPaidSubscriber ? (
                                /* Locked state for trial users */
                                <div className="rounded-2xl border-2 border-dashed border-amber-200 bg-amber-50/50 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                                  <div className="flex items-center gap-3.5">
                                    <div className="h-10 w-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                                      <Lock className="h-5 w-5" />
                                    </div>
                                    <div>
                                      <h4 className="text-sm font-bold text-gray-800">
                                        Exclusive Add-on for Paid Subscribers
                                      </h4>
                                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                                        Pay as you go extra credits are available exclusively to
                                        active subscribers. Choose a Basic, Pro, or Agency plan
                                        above to unlock extra tour credits.
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      window.scrollTo({ top: 300, behavior: "smooth" });
                                    }}
                                    className="bg-[#0277bd] hover:bg-[#0266a1] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all shrink-0 cursor-pointer shadow-sm"
                                  >
                                    Select a Plan Above
                                  </button>
                                </div>
                              ) : (
                                /* Active paid user purchase interface */
                                <div className="rounded-2xl border bg-gradient-to-br from-slate-50 to-blue-50/20 p-6 space-y-5 shadow-xs">
                                  {/* Current status summary pill */}
                                  <div className="grid sm:grid-cols-3 gap-3">
                                    <div className="bg-white border rounded-xl p-3 shadow-xs">
                                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                                        Base Plan Quota
                                      </span>
                                      <span className="text-base font-extrabold text-gray-800 capitalize">
                                        {profile.plan} ({userBaseLimit} tours)
                                      </span>
                                    </div>
                                    <div className="bg-white border rounded-xl p-3 shadow-xs">
                                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                                        Purchased Extra Credits
                                      </span>
                                      <span className="text-base font-extrabold text-[#0277bd]">
                                        +{currentExtraCredits} extra
                                      </span>
                                    </div>
                                    <div className="bg-white border rounded-xl p-3 shadow-xs">
                                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                                        Total Publishing Capacity
                                      </span>
                                      <span className="text-base font-extrabold text-emerald-600">
                                        {currentCapacity} tours total
                                      </span>
                                    </div>
                                  </div>

                                  {/* Quantity Selector */}
                                  <div className="space-y-2.5">
                                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                                      <Coins className="h-3.5 w-3.5 text-amber-500" /> Select Number
                                      of Extra Credits
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {[1, 2, 5, 10, 20].map((num) => (
                                        <button
                                          key={num}
                                          type="button"
                                          onClick={() => setPaygCredits(num)}
                                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                            paygCredits === num
                                              ? "bg-[#0277bd] text-white border-[#0277bd] shadow-sm scale-102"
                                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                                          }`}
                                        >
                                          +{num} {num === 1 ? "Credit" : "Credits"} (₹{num * 100})
                                        </button>
                                      ))}

                                      {/* Custom stepper */}
                                      <div className="flex items-center border rounded-xl bg-white overflow-hidden ml-auto">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPaygCredits((prev) => Math.max(1, prev - 1))
                                          }
                                          className="px-2.5 py-2 text-gray-500 hover:bg-gray-100 transition-colors"
                                          title="Decrease"
                                        >
                                          <Minus className="h-3.5 w-3.5" />
                                        </button>
                                        <input
                                          type="number"
                                          min={1}
                                          max={100}
                                          value={paygCredits}
                                          onChange={(e) => {
                                            const val = parseInt(e.target.value, 10);
                                            if (!isNaN(val) && val >= 1)
                                              setPaygCredits(Math.min(100, val));
                                            else if (e.target.value === "") setPaygCredits(1);
                                          }}
                                          className="w-14 text-center text-xs font-bold border-0 focus:ring-0 py-1.5"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPaygCredits((prev) => Math.min(100, prev + 1))
                                          }
                                          className="px-2.5 py-2 text-gray-500 hover:bg-gray-100 transition-colors"
                                          title="Increase"
                                        >
                                          <Plus className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Live calculation banner & Checkout Button */}
                                  <div className="bg-white border rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
                                    <div className="space-y-1 text-center sm:text-left">
                                      <div className="text-xs text-gray-500">
                                        Publish{" "}
                                        <strong className="text-gray-900 font-bold">
                                          +{paygCredits} extra tour{paygCredits > 1 ? "s" : ""}
                                        </strong>
                                        {" • "}New allowance:{" "}
                                        <span className="font-bold text-emerald-600">
                                          {userBaseLimit} base + {currentExtraCredits + paygCredits}{" "}
                                          extra = {newCapacity} tours
                                        </span>
                                      </div>
                                      <div className="text-xs text-gray-400">
                                        One-time payment • Never expires • Immediate activation
                                      </div>
                                    </div>
                                    <Button
                                      onClick={() => triggerPayAsYouGo(paygCredits)}
                                      disabled={buyingCredits}
                                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2.5 h-11 rounded-xl shadow-md hover:shadow-lg transition-all w-full sm:w-auto text-sm cursor-pointer shrink-0"
                                    >
                                      <Zap className="h-4 w-4 mr-1.5 fill-white" />
                                      {buyingCredits
                                        ? "Opening Checkout..."
                                        : `Buy ${paygCredits} Credit${paygCredits > 1 ? "s" : ""} • ₹${paygCredits * 100}`}
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Invoicing and Billing History */}
                      <div className="space-y-3 pt-6 border-t">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                            Billing History
                          </h3>
                          <span className="text-[11px] text-gray-400 font-medium">
                            Automated records & order confirmations
                          </span>
                        </div>
                        <div className="rounded-xl border overflow-hidden shadow-sm">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-slate-50 text-gray-500 font-bold border-b">
                              <tr>
                                <th className="p-3">Billing Date</th>
                                <th className="p-3">Invoice / Ref ID</th>
                                <th className="p-3">Plan / Description</th>
                                <th className="p-3">Amount</th>
                                <th className="p-3 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 font-medium text-gray-600">
                              {userSubscriptions.length === 0 &&
                              (!profile?.plan || profile?.plan === "trial") ? (
                                <tr>
                                  <td
                                    colSpan={5}
                                    className="p-6 text-center text-gray-400 italic bg-gray-50/50"
                                  >
                                    No billing records found. Your invoices and payments will
                                    compile here once you upgrade to a premium plan.
                                  </td>
                                </tr>
                              ) : (
                                (userSubscriptions.length > 0
                                  ? userSubscriptions
                                  : [
                                      {
                                        id: profile?.id || "sub_active",
                                        created_at: profile?.created_at || new Date().toISOString(),
                                        plan: profile?.plan || "agency",
                                        status: "active",
                                        amount_inr:
                                          profile?.plan === "agency"
                                            ? 2999
                                            : profile?.plan === "pro"
                                              ? 1499
                                              : 499,
                                        razorpay_subscription_id: null,
                                      },
                                    ]
                                ).map((sub: any, idx: number) => {
                                  const isPayg = sub.plan === "pay_as_you_go";
                                  const creditsAmount = sub.amount_inr || 0;
                                  const creditsCount = Math.round(creditsAmount / 100);

                                  const planLabel = isPayg
                                    ? `${creditsCount > 0 ? `${creditsCount} ` : ""}Extra Tour Credits (Pay As You Go)`
                                    : `${(sub.plan || "active").charAt(0).toUpperCase() + (sub.plan || "active").slice(1)} Tier Monthly Plan`;

                                  const invoiceId = sub.razorpay_subscription_id
                                    ? sub.razorpay_subscription_id.startsWith("sub_") ||
                                      sub.razorpay_subscription_id.startsWith("pay_")
                                      ? sub.razorpay_subscription_id
                                      : `INV-${sub.id ? sub.id.slice(0, 8).toUpperCase() : `2026-00${idx + 1}`}`
                                    : `INV-${sub.id ? sub.id.slice(0, 8).toUpperCase() : `2026-00${idx + 1}`}`;

                                  const amountFormatted = `₹${(
                                    sub.amount_inr ??
                                    (sub.plan === "agency" ? 2999 : sub.plan === "pro" ? 1499 : 499)
                                  ).toLocaleString("en-IN")}`;

                                  return (
                                    <tr
                                      key={sub.id || idx}
                                      className="hover:bg-slate-50/40 transition-colors"
                                    >
                                      <td className="p-3 whitespace-nowrap">
                                        {formatDateIN(
                                          sub.created_at ||
                                            sub.start_date ||
                                            new Date().toISOString(),
                                        )}
                                      </td>
                                      <td className="p-3 font-mono text-[11px] text-slate-700 font-semibold">
                                        {invoiceId}
                                      </td>
                                      <td className="p-3 font-semibold text-gray-800 flex items-center gap-1.5">
                                        {isPayg ? (
                                          <Zap className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0" />
                                        ) : (
                                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                                        )}
                                        <span>{planLabel}</span>
                                      </td>
                                      <td className="p-3 font-bold text-gray-900 whitespace-nowrap">
                                        {amountFormatted}
                                      </td>
                                      <td className="p-3 text-right">
                                        {sub.status === "cancelled" ? (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 uppercase tracking-wider">
                                            Cancelled
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                                            Paid
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* TABS: REFERRALS TAB (25% Lifetime Recurring Commission - Admin Assigned Only) */}
              {activeTab === "referrals" &&
                hasReferralAccess &&
                (() => {
                  const totalEarned = referralCommissions
                    .filter((c) => c.status !== "void")
                    .reduce((sum, c) => sum + (Number(c.commission_amount_inr) || 0), 0);

                  const totalPaid = referralPayouts.reduce(
                    (sum, p) => sum + (Number(p.amount_inr) || 0),
                    0,
                  );

                  const availableBalance = Math.max(0, totalEarned - totalPaid);

                  return (
                    <div className="space-y-8 max-w-4xl">
                      {/* Header */}
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-bold text-gray-800">Referral Program</h2>
                          <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
                            25% Lifetime Commission
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          Share your unique referral code with photographers and agencies. Earn 25%
                          recurring commission on every monthly subscription renewal and credit
                          purchase they make.
                        </p>
                      </div>

                      {/* Referral Code Hero Box */}
                      <div className="bg-gradient-to-br from-[#0277bd]/5 via-sky-50/50 to-indigo-50/30 border border-[#0277bd]/20 rounded-2xl p-6 shadow-sm">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                          <div className="space-y-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                              Your Personal Referral Code
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-2xl md:text-3xl font-mono font-black text-[#0277bd] tracking-widest bg-white border border-[#0277bd]/30 px-4 py-1.5 rounded-xl shadow-inner">
                                {referralCode || "LOADING..."}
                              </span>
                              <Button
                                type="button"
                                onClick={copyReferralCode}
                                variant="outline"
                                className="h-10 px-4 gap-2 font-bold text-xs border-gray-300 hover:border-[#0277bd] hover:text-[#0277bd] bg-white cursor-pointer"
                              >
                                {copiedCode ? (
                                  <>
                                    <Check className="h-4 w-4 text-emerald-600" />
                                    <span className="text-emerald-600">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-4 w-4" />
                                    <span>Copy Code</span>
                                  </>
                                )}
                              </Button>
                            </div>
                            <p className="text-[11px] text-gray-500">
                              Photographers can enter this code in the &ldquo;Referral Code&rdquo;
                              field on the signup page.
                            </p>
                          </div>

                          {/* Copy Link Option */}
                          <div className="flex flex-col gap-2 md:items-end">
                            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                              Quick Share Link
                            </span>
                            <Button
                              type="button"
                              onClick={copyReferralLink}
                              className="bg-[#0277bd] hover:bg-[#0266a1] text-white font-bold h-10 px-5 gap-2 shadow-sm text-xs cursor-pointer"
                            >
                              {copiedLink ? (
                                <>
                                  <Check className="h-4 w-4" /> Link Copied!
                                </>
                              ) : (
                                <>
                                  <ExternalLink className="h-4 w-4" /> Copy Direct Signup Link
                                </>
                              )}
                            </Button>
                            <span className="text-[10px] text-gray-400">
                              Auto-fills your referral code upon opening signup
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* KPI Cards Grid */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-slate-50 border border-gray-200/80 rounded-2xl p-4 space-y-1">
                          <div className="flex items-center justify-between text-gray-400">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Referred
                            </span>
                            <Users className="h-4 w-4 text-[#0277bd]" />
                          </div>
                          <div className="text-2xl font-black text-gray-800">{referralsCount}</div>
                          <p className="text-[10px] text-gray-400">Active attributions</p>
                        </div>

                        <div className="bg-slate-50 border border-gray-200/80 rounded-2xl p-4 space-y-1">
                          <div className="flex items-center justify-between text-gray-400">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Lifetime Earned
                            </span>
                            <DollarSign className="h-4 w-4 text-emerald-600" />
                          </div>
                          <div className="text-2xl font-black text-emerald-600">
                            ₹{Math.round(totalEarned).toLocaleString("en-IN")}
                          </div>
                          <p className="text-[10px] text-gray-400">25% recurring total</p>
                        </div>

                        <div className="bg-slate-50 border border-gray-200/80 rounded-2xl p-4 space-y-1">
                          <div className="flex items-center justify-between text-gray-400">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Unpaid Balance
                            </span>
                            <Wallet className="h-4 w-4 text-[#0277bd]" />
                          </div>
                          <div className="text-2xl font-black text-[#0277bd]">
                            ₹{Math.round(availableBalance).toLocaleString("en-IN")}
                          </div>
                          <p className="text-[10px] text-gray-400">Ready for next payout</p>
                        </div>

                        <div className="bg-slate-50 border border-gray-200/80 rounded-2xl p-4 space-y-1">
                          <div className="flex items-center justify-between text-gray-400">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Total Settled
                            </span>
                            <CheckCircle2 className="h-4 w-4 text-blue-600" />
                          </div>
                          <div className="text-2xl font-black text-gray-800">
                            ₹{Math.round(totalPaid).toLocaleString("en-IN")}
                          </div>
                          <p className="text-[10px] text-gray-400">Paid out to date</p>
                        </div>
                      </div>

                      {/* Two Column Layout: Payout Settings & Commission Ledger */}
                      <div className="grid md:grid-cols-5 gap-8 pt-2">
                        {/* Left: Payout Settings Form (2 cols) */}
                        <div className="md:col-span-2 space-y-4">
                          <div>
                            <h3 className="text-base font-bold text-gray-800">
                              Payout Preferences
                            </h3>
                            <p className="text-xs text-gray-400 mt-0.5">
                              Enter your UPI ID or bank details to receive monthly commission
                              settlements.
                            </p>
                          </div>

                          <form
                            onSubmit={handleSavePayoutDetails}
                            className="space-y-4 bg-slate-50/50 border rounded-2xl p-5"
                          >
                            <div className="space-y-1.5">
                              <Label
                                htmlFor="payoutUpi"
                                className="text-xs font-bold text-gray-600"
                              >
                                UPI ID (Instant Payout)
                              </Label>
                              <Input
                                id="payoutUpi"
                                placeholder="e.g. yourname@okhdfcbank"
                                value={payoutUpiId}
                                onChange={(e) => setPayoutUpiId(e.target.value)}
                                className="bg-white text-sm"
                              />
                              <p className="text-[10px] text-gray-400">
                                Supports GPay, PhonePe, Paytm, or BHIM UPI IDs.
                              </p>
                            </div>

                            <div className="space-y-1.5">
                              <Label
                                htmlFor="payoutName"
                                className="text-xs font-bold text-gray-600"
                              >
                                Account Holder Name
                              </Label>
                              <Input
                                id="payoutName"
                                placeholder="e.g. Prashant Kumar"
                                value={payoutAccountName}
                                onChange={(e) => setPayoutAccountName(e.target.value)}
                                className="bg-white text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label
                                htmlFor="payoutBank"
                                className="text-xs font-bold text-gray-600"
                              >
                                Bank Account Number (Optional)
                              </Label>
                              <Input
                                id="payoutBank"
                                placeholder="Account number"
                                value={payoutBankAccount}
                                onChange={(e) => setPayoutBankAccount(e.target.value)}
                                className="bg-white text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label
                                htmlFor="payoutIfsc"
                                className="text-xs font-bold text-gray-600"
                              >
                                IFSC Code (Optional)
                              </Label>
                              <Input
                                id="payoutIfsc"
                                placeholder="e.g. HDFC0001234"
                                value={payoutIfsc}
                                onChange={(e) => setPayoutIfsc(e.target.value.toUpperCase())}
                                className="bg-white text-sm uppercase font-mono"
                              />
                            </div>

                            <Button
                              type="submit"
                              disabled={savingPayout}
                              className="w-full bg-[#0277bd] hover:bg-[#0266a1] text-white font-bold h-10 shadow-sm text-xs cursor-pointer mt-2"
                            >
                              {savingPayout ? "Saving Details..." : "Save Payout Details"}
                            </Button>
                          </form>
                        </div>

                        {/* Right: Commission Activity Ledger (3 cols) */}
                        <div className="md:col-span-3 space-y-4">
                          <div>
                            <h3 className="text-base font-bold text-gray-800">
                              Earnings & Commission History
                            </h3>
                            <p className="text-xs text-gray-400 mt-0.5">
                              Lifetime 25% commissions logged automatically on each renewal.
                            </p>
                          </div>

                          <div className="border rounded-2xl overflow-hidden shadow-sm bg-white">
                            <div className="overflow-x-auto max-h-[420px]">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b text-gray-500 uppercase tracking-wider font-bold text-[10px] sticky top-0">
                                  <tr>
                                    <th className="p-3 pl-4">Date</th>
                                    <th className="p-3">Plan / Item</th>
                                    <th className="p-3 text-right">Payment</th>
                                    <th className="p-3 text-right">Commission (25%)</th>
                                    <th className="p-3 text-center pr-4">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 font-medium text-gray-600">
                                  {referralCommissions.length === 0 ? (
                                    <tr>
                                      <td
                                        colSpan={5}
                                        className="p-8 text-center text-gray-400 italic bg-gray-50/50"
                                      >
                                        No commissions recorded yet. Once users sign up with your
                                        code and make a purchase, earnings will appear here
                                        instantly.
                                      </td>
                                    </tr>
                                  ) : (
                                    referralCommissions.map((comm: any) => (
                                      <tr
                                        key={comm.id}
                                        className="hover:bg-slate-50/50 transition-colors"
                                      >
                                        <td className="p-3 pl-4 text-gray-400 whitespace-nowrap">
                                          {formatDateIN(comm.created_at)}
                                        </td>
                                        <td className="p-3 font-semibold text-gray-700 capitalize whitespace-nowrap">
                                          {comm.plan_name === "pay_as_you_go"
                                            ? "Tour Credits"
                                            : `${comm.plan_name} Plan`}
                                        </td>
                                        <td className="p-3 text-right font-mono text-gray-500 whitespace-nowrap">
                                          ₹
                                          {Number(comm.payment_amount_inr || 0).toLocaleString(
                                            "en-IN",
                                          )}
                                        </td>
                                        <td className="p-3 text-right font-mono font-bold text-emerald-600 whitespace-nowrap">
                                          ₹
                                          {Number(comm.commission_amount_inr || 0).toLocaleString(
                                            "en-IN",
                                          )}
                                        </td>
                                        <td className="p-3 text-center pr-4 whitespace-nowrap">
                                          {comm.status === "paid" ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                              Paid
                                            </span>
                                          ) : comm.status === "void" ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                              Void
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                              Approved
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Recent Payout Settlements list if any */}
                          {referralPayouts.length > 0 && (
                            <div className="space-y-2 pt-2">
                              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                                Settlement Receipts
                              </span>
                              <div className="space-y-2">
                                {referralPayouts.map((pay: any) => (
                                  <div
                                    key={pay.id}
                                    className="bg-slate-50 border rounded-xl p-3 flex items-center justify-between text-xs"
                                  >
                                    <div>
                                      <span className="font-bold text-gray-800">
                                        ₹{Number(pay.amount_inr).toLocaleString("en-IN")} settled
                                        via {pay.payout_method?.toUpperCase()}
                                      </span>
                                      <div className="text-[10px] text-gray-400">
                                        Ref: {pay.transaction_reference} •{" "}
                                        {formatDateIN(pay.paid_at)}
                                      </div>
                                    </div>
                                    <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                                      <Check className="h-3.5 w-3.5" /> Completed
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* TABS 4: ACCESS TAB */}
              {activeTab === "access" && (
                <div className="space-y-6 max-w-2xl">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800">API Access & Integration</h2>
                    <p className="text-xs text-gray-400 mt-1">
                      Review active OAuth authorization permissions granted to PanoPublish.
                    </p>
                  </div>

                  <div className="border rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-5 bg-slate-50/50">
                    {/* Visual Google & Street view logo card */}
                    <div className="flex items-center gap-4">
                      {/* Google G logo */}
                      <div className="w-16 h-16 rounded-2xl bg-white border flex items-center justify-center shadow-sm">
                        <svg className="w-8 h-8" viewBox="0 0 24 24">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            fillRule="evenodd"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            fillRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div className="h-0.5 w-8 bg-gray-300 border-dashed" />
                      {/* Street view pegman circle */}
                      <div className="w-16 h-16 rounded-2xl bg-[#0277bd] flex items-center justify-center shadow-md">
                        <Globe className="w-8 h-8 text-white animate-pulse" />
                      </div>
                    </div>

                    {isGoogleConnected ? (
                      <div className="space-y-4 w-full max-w-sm">
                        <div className="space-y-1">
                          <span className="text-green-600 font-extrabold text-sm flex items-center justify-center gap-1">
                            <CheckCircle2 className="h-4.5 w-4.5" /> Authorized Connection Active
                          </span>
                          <p className="text-xs text-gray-500 font-semibold">{googleEmail}</p>
                          <p className="text-[10px] text-gray-400 px-4">
                            PanoPublish has active permissions to publish, retrieve, construct, and
                            delete virtual tour scenes and constellation links under your Google
                            Account directly on Google Maps.
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            onClick={connectGoogle}
                            className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-bold h-10 shadow cursor-pointer text-xs uppercase tracking-wider"
                          >
                            Switch Account
                          </Button>
                          <Button
                            type="button"
                            onClick={revokeGoogleAccess}
                            className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold h-10 shadow cursor-pointer text-xs uppercase tracking-wider"
                          >
                            Revoke Access
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 w-full max-w-sm">
                        <div className="space-y-1">
                          <span className="text-gray-400 font-extrabold text-sm block">
                            No Google Account Connected
                          </span>
                          <p className="text-[10px] text-gray-400 px-4">
                            You must connect your Google Account to authorize PanoPublish to publish
                            360-degree scene uploads directly to Google Maps and Street View.
                          </p>
                        </div>
                        <Button
                          onClick={connectGoogle}
                          className="w-full bg-[#0277bd] hover:bg-[#0266a1] text-white font-bold h-10 shadow cursor-pointer text-xs uppercase tracking-wider"
                        >
                          Connect Google Account
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TABS 5: SUPPORT TAB */}
              {activeTab === "support" && (
                <div className="space-y-6 max-w-2xl">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800">Support Desk Help</h2>
                    <p className="text-xs text-gray-400 mt-1">
                      Get in touch with the team or browse commonly asked support queries.
                    </p>
                  </div>

                  <div className="bg-slate-50 border p-6 rounded-2xl flex flex-col md:flex-row items-center gap-6 justify-between">
                    <div className="space-y-1 flex-1">
                      <h3 className="text-base font-bold text-gray-700">
                        Immediate WhatsApp Assistance
                      </h3>
                      <p className="text-xs text-gray-400 leading-snug">
                        Connect directly to a support representative. Mon–Sat 10:00 AM – 7:00 PM
                        IST.
                      </p>
                    </div>
                    <a
                      href={waLink(
                        `Hi PanoPublish Support, I need help with my account. Email is ${user?.email}`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 w-full md:w-auto"
                    >
                      <Button className="w-full md:w-auto bg-[#25d366] hover:bg-[#20ba5a] text-white font-bold px-6 shadow flex items-center justify-center gap-2">
                        <svg
                          className="h-5 w-5 fill-white shrink-0"
                          viewBox="0 0 24 24"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path d="M12.012 2c-5.506 0-9.97 4.463-9.97 9.97 0 1.954.563 3.778 1.533 5.326L2 22l4.863-1.277c1.492.812 3.197 1.277 5.013 1.277 5.506 0 9.97-4.462 9.97-9.97 0-5.506-4.464-9.97-9.97-9.97zm5.556 14.133c-.244.688-1.22 1.25-1.676 1.302-.38.043-.876.086-2.457-.544-2.022-.806-3.327-2.868-3.432-3.007-.105-.138-.857-1.14-.857-2.176 0-1.036.541-1.545.733-1.754.192-.209.418-.261.558-.261.14 0 .28 0 .401.006.126.006.297-.047.464.356.172.417.587 1.433.637 1.538.05.105.084.227.013.367-.07.14-.15.304-.253.424-.105.12-.22.268-.314.372-.105.115-.213.24-.092.449.122.209.544.897 1.164 1.448.799.71 1.472.93 1.68.102.209.116.33.105.452.122.122.017.525-.61.666-.818.14-.209.28-.174.47-.105.193.07 1.22.575 1.43.68.209.105.349.157.401.247.052.09.052.525-.192 1.213z" />
                        </svg>
                        Chat on WhatsApp
                      </Button>
                    </a>
                  </div>

                  {/* FAQ Accordion list */}
                  <div className="space-y-3 pt-4 border-t">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                      Frequently Asked Support FAQs
                    </h3>

                    <div className="rounded-xl border p-4 space-y-1 bg-white hover:bg-slate-50/20 transition-colors">
                      <h4 className="text-xs font-bold text-gray-700">
                        How long does Google take to publish my scenes?
                      </h4>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Google processes uploads asynchronously in the background. Typical time to
                        display on Google Maps is around **2 to 24 hours**. Check standard
                        processing using the **Sync Google Status** option inside your tour's
                        publish section.
                      </p>
                    </div>

                    <div className="rounded-xl border p-4 space-y-1 bg-white hover:bg-slate-50/20 transition-colors">
                      <h4 className="text-xs font-bold text-gray-700">
                        Can I update nadir sizing or logo after publishing?
                      </h4>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Yes! Simply open your tour, go to the Publish tab, customize your Nadir
                        blur, logo size, or position, and select **Reset & Delete from Google**.
                        This removes stale spheres and lets you re-publish fresh scenes in a single
                        click.
                      </p>
                    </div>

                    <div className="rounded-xl border p-4 space-y-1 bg-white hover:bg-slate-50/20 transition-colors">
                      <h4 className="text-xs font-bold text-gray-700">
                        What billing configurations are supported?
                      </h4>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Payments are processed securely via Razorpay, supporting UPI (GPay, PhonePe,
                        Paytm), net banking, standard EMI credit/debit cards, and corporate
                        corporate cards.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
