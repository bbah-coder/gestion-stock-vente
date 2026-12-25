import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

function base64Decode(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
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
    ["decrypt"],
  );
}

async function decryptPassword(
  encryptedPassword: string,
  encryptionIv: string,
  secret: string,
) {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64Decode(encryptionIv) },
    await deriveKey(secret),
    base64Decode(encryptedPassword),
  );

  return new TextDecoder().decode(decrypted);
}

serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) {
      return new Response(
        JSON.stringify({ error: "Authentification requise" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { userId } = await request.json();
    if (typeof userId !== "string" || !userId) {
      return new Response(
        JSON.stringify({ error: "Utilisateur invalide" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return new Response(
        JSON.stringify({ error: "Authentification invalide" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { data: reviewer, error: reviewerError } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (reviewerError || reviewer?.role !== "super_admin") {
      return new Response(
        JSON.stringify({ error: "Accès refusé" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { data: resetRequest, error: resetError } = await supabaseAdmin
      .from("password_reset_requests")
      .select(
        "id, encrypted_password, encryption_iv",
      )
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (resetError) {
      throw resetError;
    }

    if (resetRequest) {
      const encryptionSecret = Deno.env.get(
        "RESET_PASSWORD_ENCRYPTION_KEY",
      );
      if (
        !encryptionSecret ||
        !resetRequest.encrypted_password ||
        !resetRequest.encryption_iv
      ) {
        throw new Error("Demande de mot de passe invalide");
      }

      const password = await decryptPassword(
        resetRequest.encrypted_password,
        resetRequest.encryption_iv,
        encryptionSecret,
      );

      const { error: passwordError } =
        await supabaseAdmin.auth.admin.updateUserById(
          userId,
          { password },
        );

      if (passwordError) {
        throw passwordError;
      }
    }

    const { error: activateError } = await supabaseAdmin
      .from("profiles")
      .update({ active: true })
      .eq("id", userId);

    if (activateError) {
      throw activateError;
    }

    if (resetRequest) {
      const { error: requestUpdateError } = await supabaseAdmin
        .from("password_reset_requests")
        .update({
          status: "approved",
          reviewed_at: new Date().toISOString(),
          reviewed_by: reviewer.id,
          encrypted_password: null,
          encryption_iv: null,
        })
        .eq("id", resetRequest.id);

      if (requestUpdateError) {
        throw requestUpdateError;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        passwordResetApplied: Boolean(resetRequest),
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error(error);
    return new Response(
      JSON.stringify({ error: "Erreur lors de l'activation" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
