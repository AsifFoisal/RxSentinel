/**
 * Typed API client for the RxSentinel backend (FastAPI, see PHASE4_SPEC §2).
 * Every fetch call in the frontend lives here, so the contract is in one
 * place. Base URL from NEXT_PUBLIC_API_URL, default http://127.0.0.1:8000.
 */

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export type Provenance = "database" | "web-unverified";
export type ScanList = "prescription" | "dispensed";
export type RiskLevel = "Low" | "Warning" | "Unknown" | "High";

export interface Medicine {
  brand?: string;
  generic?: string;
  /** Ingredients (web-unverified rows carry the web-searched composition). */
  ingredients?: string[];
  strength_parts?: string[];
  strength_mg?: number;
  doses_per_day?: number;
  expiry?: string | null;
  batch?: string | null;
  source?: string;
  confidence?: number;
  /** Short "what is it for" excerpt from the generic monograph
      (indications) — display only, attached by the API when on file. */
  indications?: string;
  /** Where the composition came from. Web rows are labelled, never DB fact. */
  provenance?: Provenance;
}

export interface NeedsConfirmationItem {
  brand?: string;
  generic?: string;
  doses_per_day?: number;
  strength_mg?: number;
  reason?: string;
  stated_generic?: string;
  source?: string;
  confidence?: number;
}

export interface Prescription {
  medicines: Medicine[];
  needs_confirmation: NeedsConfirmationItem[];
  source?: string;
  confidence_threshold?: number;
  disclaimer?: string;
  list?: ScanList;
  /** Document-level pack dates (strip edge / packet back). Present
      when the scan found EXP/batch — possibly with no medicine named
      in the same image. */
  expiry?: string;
  batch?: string;
}

export interface Finding {
  code: string;
  severity: string;
  ingredient_a?: string;
  ingredient_b?: string;
  ingredient?: string;
  medicines?: string[];
  medicine?: string;
  expiry?: string;
  days_left?: number;
  title: string;
  detail: string;
  management?: string;
  source?: string;
  verified_via?: string;
  mechanism_source?: string;
  action?: string;
  /** Authenticity findings: what the pack said vs what our DB has. */
  spoken?: string;
  database?: string;
  batch?: string;
}

export interface SafetyReport {
  risk_level: RiskLevel;
  medicines_checked: number;
  medicines_resolved: number;
  findings: Finding[];
  counts: Record<string, number>;
  coverage: {
    pairs_checked: number;
    pairs_with_data: number;
    ingredients_with_max: number;
    ingredients_totalled: number;
    expiry_checked: number;
    expiry_unparseable: number;
    expiry_total: number;
  };
  disclaimer: string;
}

export interface ScanResponse {
  prescription: Prescription;
  report: SafetyReport | null;
  provenance?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Sources are attached to an assistant message after the reply
  arrives; they are never sent back to the API (sendChat strips
  them, so the wire contract stays {role, content}). */
  sources?: ChatSource[];
}

export interface ChatSource {
  id: string;
  source: string;
  text: string;
}

export interface ChatResponse {
  answer: string;
  sources: ChatSource[];
}

export type RequestStatus = "pending" | "approved" | "rejected";

export interface MedicineRequest {
  id: string;
  brand: string;
  generic_title?: string;
  ingredients: string[];
  strength_parts: string[];
  dosage_form?: string;
  company?: string;
  source?: string;
  source_verified: boolean;
  scan_count: number;
  first_seen?: string;
  last_seen?: string;
  status: RequestStatus;
}

export type ReconcileRowStatus =
  | "matched"
  | "substituted"
  | "wrong_strength"
  | "missing"
  | "extra";

export interface ReconcileRow {
  prescribed: Medicine | null;
  dispensed: Medicine | null;
  status: ReconcileRowStatus;
  dose_difference: boolean;
  unverified: boolean;
  note: string;
}

export interface ReconcileReport {
  status: "all_matched" | "needs_attention";
  summary: {
    matched: number;
    substituted: number;
    missing: number;
    extra: number;
    wrong_strength: number;
    dose_differences: number;
  };
  rows: ReconcileRow[];
}

/** Error carrying the backend's `{detail: "..."}` message — never a stack trace. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let detail = `Request failed (${res.status})`;
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === "string" && body.detail) detail = body.detail;
  } catch {
    // Non-JSON error body: keep the generic message, never surface raw text.
  }
  return new ApiError(res.status, detail);
}

async function jsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/health`);
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean };
    return body.ok === true;
  } catch {
    return false;
  }
}

/** Which reader runs the scan. The product always uses the vision
    LLM ("llm"); "auto" stays only for API compatibility with older
    clients. */
export type ReaderMode = "llm" | "auto";

/**
 * Scan an image with the vision AI (the only reader in the UI). The
 * API's `prescription.source` reports which reader produced the text.
 */
export async function scanImage(
  image: File,
  list: ScanList,
  opts?: { reader?: ReaderMode },
): Promise<ScanResponse> {
  const form = new FormData();
  form.append("image", image);
  form.append("list", list);
  form.append("reader", opts?.reader ?? "llm");
  const res = await fetch(`${API_URL}/api/scan`, {
    method: "POST",
    body: form,
  });
  return jsonOrThrow<ScanResponse>(res);
}

/**
 * Scan several images as one batch — a prescription plus the medicine
 * strips, or several strips on their own. The backend reads each
 * image the same way scanImage reads one, merges the medicines
 * (identical ones counted once) and assesses them together, so one
 * report covers all of them. Same response shape as scanImage, with
 * prescription.image_count = number of images scanned. At most 10
 * images per batch.
 */
export async function scanBatch(
  images: File[],
  list: ScanList,
  opts?: { reader?: ReaderMode },
): Promise<ScanResponse> {
  const form = new FormData();
  for (const image of images) form.append("images", image);
  form.append("list", list);
  form.append("reader", opts?.reader ?? "llm");
  const res = await fetch(`${API_URL}/api/scan-batch`, {
    method: "POST",
    body: form,
  });
  return jsonOrThrow<ScanResponse>(res);
}

/**
 * POST /api/reconcile — compare a prescribed list against the
 * dispensed medicines. Throws ApiError (422 when the prescribed
 * side has no medicines).
 */
export async function reconcile(
  prescription: Prescription,
  dispensed: Prescription,
): Promise<ReconcileReport> {
  const res = await fetch(`${API_URL}/api/reconcile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prescription, dispensed }),
  });
  return jsonOrThrow<ReconcileReport>(res);
}

export async function sendChat(
  messages: ChatMessage[],
  context: { prescription: Prescription; report: SafetyReport | null },
): Promise<ChatResponse> {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Sources ride on the local message objects only — strip them so
    // the request stays exactly {role, content} as the API expects.
    body: JSON.stringify({
      messages: messages.map(({ role, content }) => ({ role, content })),
      context,
    }),
  });
  return jsonOrThrow<ChatResponse>(res);
}

/** Homepage robot assistant: general questions grounded in our
    medicine database + live web search (POST /api/robot-chat).
    Same wire shape as sendChat, no scan context. */
export interface RobotChatResponse extends ChatResponse {
  grounding: { db: boolean; web: boolean; terms: string[] };
}

export async function sendRobotChat(
  messages: ChatMessage[],
): Promise<RobotChatResponse> {
  const res = await fetch(`${API_URL}/api/robot-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: messages.map(({ role, content }) => ({ role, content })),
      context: {},
    }),
  });
  return jsonOrThrow<RobotChatResponse>(res);
}

function adminHeaders(password: string): Record<string, string> {
  return { "X-Admin-Password": password };
}

export async function listMedicineRequests(
  password: string,
  status: RequestStatus,
): Promise<MedicineRequest[]> {
  const res = await fetch(
    `${API_URL}/api/admin/medicine-requests?status=${status}`,
    { headers: adminHeaders(password) },
  );
  const body = await jsonOrThrow<{ requests: MedicineRequest[] }>(res);
  return body.requests;
}

export async function approveMedicineRequest(
  password: string,
  id: string,
): Promise<{ ok: boolean; brand: string }> {
  const res = await fetch(
    `${API_URL}/api/admin/medicine-requests/${encodeURIComponent(id)}/approve`,
    { method: "POST", headers: adminHeaders(password) },
  );
  return jsonOrThrow<{ ok: boolean; brand: string }>(res);
}

export async function rejectMedicineRequest(
  password: string,
  id: string,
  reason: string,
): Promise<{ ok: boolean }> {
  const res = await fetch(
    `${API_URL}/api/admin/medicine-requests/${encodeURIComponent(id)}/reject`,
    {
      method: "POST",
      headers: {
        ...adminHeaders(password),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reason }),
    },
  );
  return jsonOrThrow<{ ok: boolean }>(res);
}

/* ---------------------------------------------------- medicines directory */

export interface MedicineRow {
  brand: string;
  generic: string;
  ingredients: string[];
  strength_parts: string[];
  dosage_form: string;
  company: string;
  medicine_type: string;
  price_bdt: number | null;
  price_as_of: string;
  medex_url: string;
}

export interface MedicineSearchResponse {
  items: MedicineRow[];
  total: number;
  page: number;
  page_size: number;
  query: string;
  capped: boolean;
}

export interface MedicineDetail {
  found: boolean;
  brand?: string;
  medicine?: MedicineRow;
  monograph?: Record<string, string>;
  disclaimer?: string;
}

/** Search the medicine database (brand / generic / ingredient / company).
    Tiered server-side: brand-name hits first, then ingredient matches. */
export async function searchMedicines(
  q: string,
  page = 1,
  pageSize = 25,
): Promise<MedicineSearchResponse> {
  const params = new URLSearchParams({
    q,
    page: String(page),
    page_size: String(pageSize),
  });
  const res = await fetch(`${API_URL}/api/medicines?${params}`);
  return jsonOrThrow<MedicineSearchResponse>(res);
}

/** One brand + its generic monograph for the directory's detail panel. */
export async function getMedicineDetail(brand: string): Promise<MedicineDetail> {
  const params = new URLSearchParams({ brand });
  const res = await fetch(`${API_URL}/api/medicines/detail?${params}`);
  return jsonOrThrow<MedicineDetail>(res);
}

/* ------------------------------------------------- disease suitability */

export type DiseaseVerdict = "suitable" | "partial" | "not_indicated" | "unknown";

export interface DiseaseItem {
  medicine: string;
  verdict: DiseaseVerdict;
  reason: string;
}

export interface DiseaseResult {
  disease: string;
  medicines: string[];
  verdict: DiseaseVerdict;
  summary: string;
  items: DiseaseItem[];
  engine: string;
  ai?: boolean;
  disclaimer?: string;
  detail?: string;
}

/** Is this medicine right for this disease? Send either names (text)
    or a photo the vision reader turns into names. */
export async function checkDisease(input: {
  disease: string;
  medicines?: string;
  image?: File | null;
}): Promise<DiseaseResult> {
  const form = new FormData();
  form.append("disease", input.disease);
  form.append("medicines", input.medicines ?? "");
  if (input.image) form.append("image", input.image);
  const res = await fetch(`${API_URL}/api/disease-check`, {
    method: "POST",
    body: form,
  });
  return jsonOrThrow<DiseaseResult>(res);
}

