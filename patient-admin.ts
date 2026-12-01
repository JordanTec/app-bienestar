import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://jordantec.github.io";
const url = Deno.env.get("SUPABASE_URL")!;
const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const managedKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const key = managedKeys.default ?? legacyKey;
const admin = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const usernamePattern = /^[a-z0-9_]{3,32}$/;
const emailDomain = "@cuentas.bienestar.invalid";
const validPassword = (value: unknown) =>
  typeof value === "string" && value.length >= 12 && new TextEncoder().encode(value).length <= 72;

Deno.serve(async (request) => {
  const headers = {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
  const reply = (status: number, error?: string, result = {}) =>
    Response.json(error ? { error } : result, { status, headers });

  if (request.headers.get("origin") !== allowedOrigin) return reply(403, "Origen no autorizado.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, "Método no admitido.");

  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, "Vuelve a iniciar sesión.");
  const { data: authentication, error: authenticationError } = await admin.auth.getUser(token);
  if (authenticationError || !authentication.user) return reply(401, "Vuelve a iniciar sesión.");

  const callerId = authentication.user.id;
  const { data: caller, error: callerError } = await admin.from("profiles")
    .select("role,active,must_change_password").eq("id", callerId).maybeSingle();
  if (callerError) return reply(503, "No se pudo comprobar el acceso.");
  if (!caller?.active) return reply(403, "El acceso de esta cuenta está desactivado.");

  let input;
  try {
    input = await request.json();
  } catch {
    return reply(400, "Solicitud no válida.");
  }
  if (!input || typeof input !== "object") return reply(400, "Solicitud no válida.");

  if (input.action === "change-password") {
    if (caller.role !== "patient" || !caller.must_change_password) {
      return reply(403, "Esta cuenta no tiene un cambio pendiente.");
    }
    if (!validPassword(input.password)) return reply(400, "Elige una contraseña válida.");
    const currentPassword = input.currentPassword;
    if (!validPassword(currentPassword) || currentPassword === input.password) {
      return reply(400, "La contraseña nueva debe ser distinta de la temporal.");
    }
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const email = authentication.user.email;
    if (!email) return reply(403, "No se pudo identificar la cuenta.");
    const { data: signedIn, error: passwordError } = await client.auth.signInWithPassword({
      email, password: currentPassword,
    });
    if (passwordError || signedIn.user?.id !== callerId || !signedIn.session) {
      return reply(400, "La contraseña actual no es correcta.");
    }
    const { error: changedError } = await client.auth.updateUser({
      password: input.password,
    });
    if (changedError) return reply(503, "No se pudo cambiar la contraseña.");
    const sessionToken = signedIn.session.access_token;
    await admin.auth.admin.signOut(sessionToken, "global");
    const { data: updated, error } = await admin.rpc("finish_patient_password_setup", {
      patient: callerId,
    });
    if (error || !updated) {
      return reply(503, "La contraseña se cambió. Entra con la nueva contraseña para volver a intentarlo.");
    }
    return reply(200, undefined, { ok: true });
  }

  if (caller.role !== "therapist" || caller.must_change_password) {
    return reply(403, "Esta operación está reservada al terapeuta.");
  }

  if (input.action === "deactivate") {
    if (typeof input.patientId !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.patientId)) {
      return reply(400, "Selecciona un paciente válido.");
    }
    const { data: changed, error } = await admin.rpc("deactivate_assigned_patient", {
      therapist: callerId, patient: input.patientId,
    });
    if (error) return reply(503, "No se pudo desactivar el acceso.");
    if (!changed) return reply(403, "El paciente no está asignado a esta cuenta.");
    return reply(200, undefined, { ok: true });
  }

  if (input.action !== "create") return reply(400, "Acción no válida.");
  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (!usernamePattern.test(username) || !displayName || displayName.length > 120 || !validPassword(input.password)) {
    return reply(400, "Revisa el nombre, el usuario y la contraseña temporal.");
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: username + emailDomain,
    password: input.password,
    email_confirm: true,
  });
  if (createError || !created.user) {
    if (["email_exists", "user_already_exists"].includes(createError?.code ?? "")) {
      return reply(409, "Ese nombre de usuario ya está en uso.");
    }
    return reply(503, "No se pudo crear la cuenta.");
  }

  const { error: provisionError } = await admin.rpc("assign_new_patient", {
    therapist: callerId, patient: created.user.id, username, display_name: displayName,
  });
  if (provisionError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
    if (cleanupError) console.error("Could not remove unfinished signup", created.user.id);
    return reply(503, "No se pudo asignar el paciente.");
  }
  return reply(201, undefined, { patientId: created.user.id });
});
