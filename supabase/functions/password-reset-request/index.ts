import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

function base64Encode(bytes: Uint8Array) {
  let value = "";
  bytes.forEach((byte) => value += String.fromCharCode(byte));
  return btoa(value);
}

async function deriveKey(secret: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(secret),
  );
  return crypto.subtle.importKey(
    "raw",
    digest,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
}

async function encryptPassword(password: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(password),
  );
  return {
    encryptedPassword: base64Encode(new Uint8Array(encrypted)),
    encryptionIv: base64Encode(iv),
  };
}

serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const body = await request.json();
    const {
      username,
      phone,
      subscriptionPlan,
      monthlyPrice,
      newPassword,
    } = body;

    if (
      typeof username !== "string" ||
      typeof phone !== "string" ||
      typeof subscriptionPlan !== "string" ||
      typeof monthlyPrice !== "number" ||
      typeof newPassword !== "string"
    ) {
      return new Response(
        JSON.stringify({ error: "Informations invalides" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (
      newPassword.length < 12 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      return new Response(
        JSON.stringify({ error: "Mot de passe trop faible" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const encryptionSecret = Deno.env.get("RESET_PASSWORD_ENCRYPTION_KEY");
    if (!encryptionSecret) {
      throw new Error("Secret de chiffrement non configuré");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: shop, error: shopError } = await supabase
      .from("shops")
      .select("id, name, phone, subscription_plan, monthly_price")
      .eq("phone", phone.trim())
      .maybeSingle();

    if (shopError || !shop) {
      return new Response(
        JSON.stringify({ error: "Informations de réinitialisation invalides" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (
      String(shop.subscription_plan).toLowerCase() !== subscriptionPlan.trim().toLowerCase() ||
      Number(shop.monthly_price) !== monthlyPrice
    ) {
      return new Response(
        JSON.stringify({ error: "Informations de réinitialisation invalides" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, username, role, active, shop_id")
      .eq("username", username.trim())
      .eq("shop_id", shop.id)
      .maybeSingle();

    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: "Informations de réinitialisation invalides" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (profile.role === "super_admin") {
      return new Response(
        JSON.stringify({ error: "Compte non éligible" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { encryptedPassword, encryptionIv } =
      await encryptPassword(newPassword, encryptionSecret);

    const { error: disableError } = await supabase
      .from("profiles")
      .update({ active: false })
      .eq("id", profile.id);

    if (disableError) {
      throw disableError;
    }

    const { error: requestError } = await supabase
      .from("password_reset_requests")
      .insert({
        user_id: profile.id,
        shop_id: shop.id,
        username: profile.username,
        phone: shop.phone,
        subscription_plan: shop.subscription_plan,
        monthly_price: shop.monthly_price,
        encrypted_password: encryptedPassword,
        encryption_iv: encryptionIv,
        status: "pending",
      });

    if (requestError) {
      await supabase
        .from("profiles")
        .update({ active: profile.active })
        .eq("id", profile.id);
      throw requestError;
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Demande envoyée. Le compte est temporairement désactivé.",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error(error);
    return new Response(
      JSON.stringify({ error: "Erreur lors de la demande" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

