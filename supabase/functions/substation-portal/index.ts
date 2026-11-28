import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SESSION_TTL_SECONDS = 15 * 60;
const SIGNED_IMAGE_TTL_SECONDS = 60;
const PHOTO_BUCKET = "substation-photos";
const PROJECT_COLUMNS = [
  "id",
  "project_name",
  "capacity_kv",
  "land_area_acres",
  "village",
  "taluk",
  "district",
  "state",
  "survey_numbers",
  "availability_status",
  "original_image_path",
  "created_at",
  "updated_at",
].join(",");
const PROJECT_FIELDS = [
  "project_name",
  "capacity_kv",
  "land_area_acres",
  "village",
  "taluk",
  "district",
  "state",
  "survey_numbers",
  "availability_status",
];
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

type JsonRecord = Record<string, unknown>;

const encoder = new TextEncoder();

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  if (name.endsWith("_SECRET") && value.length < 32) {
    throw new Error(`${name} must contain at least 32 characters.`);
  }
  return value;
}

function corsHeaders(origin: string | null): HeadersInit {
  const allowedOrigin = requiredEnv("ALLOWED_ORIGIN");
  return {
    "Access-Control-Allow-Origin": origin || allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store, private",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
}

function jsonResponse(
  status: number,
  body: JsonRecord,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders(origin),
  });
}

function supabaseClient() {
  return createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((value) => binary += String.fromCharCode(value));
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function encodeHex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

function decodeBase64Url(value: string): Uint8Array {
  const standard = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = standard + "=".repeat((4 - standard.length % 4) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

async function hmac(message: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

async function issueSessionToken(projectId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url(encoder.encode(JSON.stringify({
    aud: "substation-portal",
    project_id: projectId,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
    jti: crypto.randomUUID(),
  })));
  const signature = encodeBase64Url(await hmac(payload, requiredEnv("SUBSTATION_SESSION_SECRET")));
  return `${payload}.${signature}`;
}

async function verifySessionToken(token: string): Promise<{ project_id: string } | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const expected = await hmac(parts[0], requiredEnv("SUBSTATION_SESSION_SECRET"));
    const supplied = decodeBase64Url(parts[1]);
    if (!equalBytes(expected, supplied)) return null;
    const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    const now = Math.floor(Date.now() / 1000);
    return claims.aud === "substation-portal" &&
      isUuid(claims.project_id) &&
      Number.isInteger(claims.exp) &&
      claims.exp > now &&
      claims.iat <= now + 30 ? { project_id: claims.project_id } : null;
  } catch {
    return null;
  }
}

async function createPasswordHash(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000,
  }, key, 256));
  return `pbkdf2_sha256$600000$${encodeBase64Url(salt)}$${encodeBase64Url(derived)}`;
}

async function passwordMatches(password: string, storedHash: string): Promise<boolean> {
  const encoded = storedHash.split("$");
  if (encoded.length !== 4 || encoded[0] !== "pbkdf2_sha256") {
    throw new Error("The configured client password hash is invalid.");
  }
  const iterations = Number(encoded[1]);
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) {
    throw new Error("The configured password hash work factor is invalid.");
  }

  const salt = decodeBase64Url(encoded[2]);
  const expected = decodeBase64Url(encoded[3]);
  if (salt.length < 16 || expected.length !== 32) {
    throw new Error("The configured client password hash is invalid.");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt,
    iterations,
  }, key, 256));
  return equalBytes(derived, expected);
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded || "unknown";
}

async function consumeLoginAttempt(request: Request, supabase: ReturnType<typeof supabaseClient>) {
  const fingerprint = encodeHex(await hmac(
    clientAddress(request),
    requiredEnv("SUBSTATION_SESSION_SECRET"),
  ));
  const { data, error } = await supabase.rpc("consume_substation_login_attempt", {
    p_fingerprint: fingerprint,
  });
  if (error) {
    console.error("substation rate limiter failed", error.code || "unknown");
    throw new Error("The access service is temporarily unavailable.");
  }
  return data === true;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function projectFields(payload: JsonRecord, creating: boolean): JsonRecord {
  const result: JsonRecord = {};
  for (const field of PROJECT_FIELDS) {
    if (!(field in payload)) continue;
    const value = payload[field];
    if (field === "capacity_kv" || field === "land_area_acres") {
      if (value !== null && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) {
        throw new Error(`${field} must be a non-negative number or null.`);
      }
    } else if (value !== null && (typeof value !== "string" || value.length > 2000)) {
      throw new Error(`${field} must be a string of 2000 characters or fewer, or null.`);
    }
    result[field] = value;
  }
  if (creating && (typeof result.project_name !== "string" || !result.project_name.trim() || result.project_name.length > 120)) {
    throw new Error("A project name of 1–120 characters is required.");
  }
  if (!creating && Object.keys(result).length === 0) {
    throw new Error("At least one project field is required.");
  }
  return result;
}

async function requireAdministrator(request: Request, supabase: ReturnType<typeof supabaseClient>) {
  const token = bearerToken(request);
  if (!token) return { response: { status: 401, error: "Administrator authentication is required." } };
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { response: { status: 401, error: "Administrator authentication is invalid." } };
  if (data.user.app_metadata?.role !== "substation_admin") {
    return { response: { status: 403, error: "Administrator access is required." } };
  }
  return { user: data.user };
}

async function runAdminAction(action: string, payload: JsonRecord, request: Request, origin: string | null) {
  const supabase = supabaseClient();
  const admin = await requireAdministrator(request, supabase);
  if ("response" in admin) return jsonResponse(admin.response.status, { error: admin.response.error }, origin);

  if (action === "admin-create") {
    const { count, error: countError } = await supabase.from("substation_projects")
      .select("id", { count: "exact", head: true });
    if (countError || (count !== null && count >= 100)) {
      return jsonResponse(409, { error: "The project limit has been reached or could not be verified." }, origin);
    }
    const values = projectFields(payload, true);
    const { data, error } = await supabase.from("substation_projects").insert(values).select(PROJECT_COLUMNS).single();
    if (error) {
      console.error("substation admin create failed", error.code || "unknown");
      return jsonResponse(400, { error: "The project could not be created." }, origin);
    }
    return jsonResponse(201, { project: data }, origin);
  }

  if (action === "admin-update") {
    if (!isUuid(payload.project_id)) return jsonResponse(400, { error: "A valid project ID is required." }, origin);
    const values = projectFields(payload, false);
    const { data, error } = await supabase.from("substation_projects").update(values)
      .eq("id", payload.project_id).select(PROJECT_COLUMNS).maybeSingle();
    if (error || !data) return jsonResponse(404, { error: "The project could not be updated." }, origin);
    return jsonResponse(200, { project: data }, origin);
  }

  if (action === "admin-delete") {
    if (!isUuid(payload.project_id)) return jsonResponse(400, { error: "A valid project ID is required." }, origin);
    const { data: project, error: lookupError } = await supabase.from("substation_projects")
      .select("id,original_image_path").eq("id", payload.project_id).maybeSingle();
    if (lookupError || !project) return jsonResponse(404, { error: "The project was not found." }, origin);
    if (project.original_image_path) {
      const { error: storageError } = await supabase.storage.from(PHOTO_BUCKET).remove([project.original_image_path]);
      if (storageError) return jsonResponse(502, { error: "The project photo could not be removed." }, origin);
    }
    const { error } = await supabase.from("substation_projects").delete().eq("id", payload.project_id);
    if (error) return jsonResponse(502, { error: "The project could not be deleted." }, origin);
    return jsonResponse(200, { deleted: true }, origin);
  }

  if (action === "admin-set-password") {
    if (!isUuid(payload.project_id) || typeof payload.password !== "string" ||
      payload.password.length < 12 || payload.password.length > 1024) {
      return jsonResponse(400, { error: "A project ID and password of at least 12 characters are required." }, origin);
    }
    const passwordHash = await createPasswordHash(payload.password);
    const { data, error } = await supabase.from("substation_projects")
      .update({ password_hash: passwordHash }).eq("id", payload.project_id).select("id").maybeSingle();
    if (error || !data) return jsonResponse(404, { error: "The Substation password could not be saved." }, origin);
    return jsonResponse(200, { password_updated: true }, origin);
  }

  if (action === "admin-upload-url") {
    if (!isUuid(payload.project_id) || typeof payload.content_type !== "string") {
      return jsonResponse(400, { error: "A project ID and supported image content type are required." }, origin);
    }
    const extension = MIME_EXTENSIONS[payload.content_type];
    if (!extension) return jsonResponse(415, { error: "Only JPEG, PNG, and WebP images are supported." }, origin);
    const { data: project, error: lookupError } = await supabase.from("substation_projects")
      .select("id").eq("id", payload.project_id).maybeSingle();
    if (lookupError || !project) return jsonResponse(404, { error: "The project was not found." }, origin);
    const path = `${payload.project_id}/${crypto.randomUUID()}.${extension}`;
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path, { upsert: false });
    if (error || !data) return jsonResponse(502, { error: "A secure photo upload could not be created." }, origin);
    return jsonResponse(200, { path, token: data.token, signed_url: data.signedUrl }, origin);
  }

  if (action === "admin-set-image") {
    if (!isUuid(payload.project_id) || typeof payload.path !== "string" ||
      !new RegExp(`^${payload.project_id}/[0-9a-f-]+\\.(jpg|png|webp)$`, "i").test(payload.path)) {
      return jsonResponse(400, { error: "A valid project photo path is required." }, origin);
    }
    const { data: signedImage, error: imageError } = await supabase.storage.from(PHOTO_BUCKET)
      .createSignedUrl(payload.path, SIGNED_IMAGE_TTL_SECONDS);
    if (imageError || !signedImage) return jsonResponse(400, { error: "The uploaded project photo was not found." }, origin);

    const { data: previous, error: lookupError } = await supabase.from("substation_projects")
      .select("original_image_path").eq("id", payload.project_id).maybeSingle();
    if (lookupError || !previous) return jsonResponse(404, { error: "The project was not found." }, origin);
    const { error: updateError } = await supabase.from("substation_projects")
      .update({ original_image_path: payload.path }).eq("id", payload.project_id);
    if (updateError) return jsonResponse(502, { error: "The project photo could not be saved." }, origin);
    if (previous.original_image_path && previous.original_image_path !== payload.path) {
      const { error: removeError } = await supabase.storage.from(PHOTO_BUCKET).remove([previous.original_image_path]);
      if (removeError) {
        console.error("substation previous photo cleanup failed", removeError.name || "unknown");
      }
    }
    return jsonResponse(200, { photo_updated: true }, origin);
  }

  return jsonResponse(400, { error: "Unknown administrator action." }, origin);
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  let allowedOrigin: string;
  try {
    allowedOrigin = requiredEnv("ALLOWED_ORIGIN");
  } catch {
    return new Response("Server configuration error.", { status: 500 });
  }

  if (origin && origin !== allowedOrigin) {
    return new Response("Origin not allowed.", { status: 403, headers: { "Vary": "Origin" } });
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") return jsonResponse(405, { error: "Method not allowed." }, origin);

  try {
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > 8192) return jsonResponse(413, { error: "Request is too large." }, origin);
    let payload: JsonRecord;
    try {
      payload = await request.json() as JsonRecord;
    } catch {
      return jsonResponse(400, { error: "A valid JSON request body is required." }, origin);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || typeof payload.action !== "string") {
      return jsonResponse(400, { error: "A valid action is required." }, origin);
    }

    if (payload.action.startsWith("admin-")) {
      return await runAdminAction(payload.action, payload, request, origin);
    }

    if (payload.action === "list") {
      const supabase = supabaseClient();
      const { data, error } = await supabase.from("substation_projects")
        .select("id,project_name").order("project_name", { ascending: true });
      if (error || !data || data.length !== 8) {
        console.error("substation public listing failed", error?.code || "unexpected record count");
        return jsonResponse(503, { error: "The Substation listing is temporarily unavailable." }, origin);
      }
      return jsonResponse(200, { projects: data }, origin);
    }

    if (payload.action === "login") {
      if (!isUuid(payload.project_id) || typeof payload.password !== "string" ||
        payload.password.length < 1 || payload.password.length > 1024) {
        return jsonResponse(400, { error: "A Substation and valid password are required." }, origin);
      }
      const supabase = supabaseClient();
      if (!await consumeLoginAttempt(request, supabase)) {
        return jsonResponse(429, { error: "Too many attempts. Try again later." }, origin);
      }
      const { data: project, error } = await supabase.from("substation_projects")
        .select("id,password_hash").eq("id", payload.project_id).maybeSingle();
      if (error || !project || !project.password_hash || !await passwordMatches(payload.password, project.password_hash)) {
        return jsonResponse(401, { error: "The password was not accepted for this Substation." }, origin);
      }
      return jsonResponse(200, {
        token: await issueSessionToken(project.id),
        expires_in: SESSION_TTL_SECONDS,
      }, origin);
    }

    if (payload.action === "project") {
      const token = bearerToken(request);
      const claims = token ? await verifySessionToken(token) : null;
      if (!claims || !isUuid(payload.project_id) || claims.project_id !== payload.project_id) {
        return jsonResponse(401, { error: "A valid session for this Substation is required." }, origin);
      }
      const supabase = supabaseClient();
      const { data: project, error } = await supabase.from("substation_projects")
        .select(PROJECT_COLUMNS).eq("id", claims.project_id).maybeSingle();
      if (error || !project) {
        return jsonResponse(404, { error: "The authorized Substation could not be found." }, origin);
      }
      let photoUrl: string | null = null;
      if (project.original_image_path) {
        const { data: image, error: imageError } = await supabase.storage.from(PHOTO_BUCKET)
          .createSignedUrl(project.original_image_path, SIGNED_IMAGE_TTL_SECONDS);
        if (imageError || !image) throw new Error("A confidential project photo could not be signed.");
        photoUrl = image.signedUrl;
      }
      return jsonResponse(200, { project: {
        id: project.id,
        project_name: project.project_name,
        capacity_kv: project.capacity_kv,
        land_area_acres: project.land_area_acres,
        village: project.village,
        taluk: project.taluk,
        district: project.district,
        state: project.state,
        survey_numbers: project.survey_numbers,
        availability_status: project.availability_status,
        photo_url: photoUrl,
      } }, origin);
    }

    return jsonResponse(400, { error: "Unknown portal action." }, origin);
  } catch (error) {
    console.error("substation portal request failed", error instanceof Error ? error.name : "unknown");
    return jsonResponse(503, { error: error instanceof Error ? error.message : "The access service is unavailable." }, origin);
  }
});
