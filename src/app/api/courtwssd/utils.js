import { isValidCourtSuffix } from "@/app/utils/courtVerification";

const DELIVERY_API = "https://zxfw.court.gov.cn/yzw/yzw-zxfw-sdfw/api/v1/sdfw";
const PDF_ORIGIN = "https://zxfy2-oss.oss-cn-north-2-gov-1.aliyuncs.com";

export function jsonResponse(payload, status = 200) {
  return Response.json(payload, { status });
}

export function parseDeliveryLink(input) {
  let parsed;
  try {
    parsed = new URL(String(input || "").trim());
  } catch {
    throw new Error("invalid_link");
  }

  const hashQuery = parsed.hash.includes("?") ? parsed.hash.slice(parsed.hash.indexOf("?") + 1) : "";
  const hashParams = new URLSearchParams(hashQuery);
  const searchParams = parsed.searchParams;
  const getParam = (key) => hashParams.get(key) || searchParams.get(key) || "";
  const params = {
    qdbh: getParam("qdbh"),
    sdbh: getParam("sdbh"),
    sdsin: getParam("sdsin"),
    mm: getParam("mm"),
  };

  if (!params.sdbh) {
    throw new Error("missing_sdbh");
  }

  return params;
}

export function sanitizeFileName(name, fallback = "document") {
  return String(name || fallback)
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || fallback;
}

export function assertAllowedPdfUrl(input) {
  let parsed;
  try {
    parsed = new URL(String(input || ""));
  } catch {
    throw new Error("invalid_file_url");
  }

  if (parsed.origin !== PDF_ORIGIN || parsed.username || parsed.password) {
    throw new Error("invalid_file_url");
  }

  // Copy only path/query onto a fixed-origin URL. Neither setter can change its host.
  // Avoid URLSearchParams here: re-encoding the query would invalidate OSS signatures.
  const target = new URL(PDF_ORIGIN);
  target.pathname = parsed.pathname;
  target.search = parsed.search;
  return target.toString();
}

export async function fetchPdfFile(input) {
  return fetch(assertAllowedPdfUrl(input), {
    // An allowed OSS URL must never redirect the server to another destination.
    redirect: "error",
    headers: { "User-Agent": "Mozilla/5.0" },
  });
}

async function postToCourt(endpoint, params) {
  const response = await fetch(`${DELIVERY_API}/${endpoint}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) throw new Error("court_request_failed");
  return response.json();
}

export async function fetchDeliveryFiles({ url, phoneLastFour = "", idLastFour } = {}) {
  const params = parseDeliveryLink(url);
  const useDocumentId = idLastFour !== undefined;
  const suffix = useDocumentId ? idLastFour : phoneLastFour;
  if (suffix !== "" && !isValidCourtSuffix(suffix, useDocumentId)) {
    throw new Error(useDocumentId ? "invalid_id" : "invalid_phone");
  }

  const policy = await postToCourt("getSfhyKg", params);
  if (policy?.code !== 200 || ![true, false, "true", "false"].includes(policy.data)) {
    throw new Error("court_request_failed");
  }
  if (policy.data === true || policy.data === "true") {
    if (!suffix) throw new Error(useDocumentId ? "id_required" : "phone_required");
    const verification = await postToCourt("checkSdryxx", { ...params, jylx: useDocumentId ? "zjhm" : "sjhm", jyz: suffix });
    if (verification?.code !== 200) throw new Error(useDocumentId ? "id_verification_failed" : "verification_failed");
  }

  const payload = await postToCourt("getWsListBySdbhNew", params);
  if (payload?.code !== 200 || !Array.isArray(payload?.data)) {
    throw new Error(payload?.msg || payload?.message || "court_response_failed");
  }

  const files = payload.data.map((item, index) => {
    const ext = String(item.c_wjgs || "pdf").replace(/^\./, "").toLowerCase();
    const baseName = sanitizeFileName(item.c_wsmc || `document-${index + 1}`, `document-${index + 1}`);
    const fileName = `${baseName}.${ext || "pdf"}`;
    return {
      id: item.c_wsbh || `${index + 1}`,
      index: index + 1,
      name: fileName,
      title: item.c_wsmc || baseName,
      format: ext || "pdf",
      courtName: item.c_fymc || "",
      createdAt: item.dt_cjsj || "",
      deliveryId: item.c_sdbh || "",
      storagePath: item.c_stbh || "",
      sourceUrl: assertAllowedPdfUrl(item.wjlj),
    };
  });

  return {
    params,
    files,
    count: files.length,
  };
}
