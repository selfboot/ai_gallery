import { fetchDeliveryFiles, jsonResponse } from "../utils";

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await fetchDeliveryFiles(body?.url, body?.phoneLastFour);
    return jsonResponse(result);
  } catch (error) {
    return jsonResponse({ error: error.message || "court_request_failed" }, 400);
  }
}
