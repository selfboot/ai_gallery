/** @jest-environment node */
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test.each([
  ["/algorithms", "en-US", "/en/algorithms"],
  ["/algorithms/skiplist", "zh-CN", "/zh/algorithms/skiplist"],
  ["/tools/imagegrid/?example=1", "fr", "/en/tools/imagegrid?example=1"],
])("legacy URL %s redirects directly to its localized path", (path, language, target) => {
  const request = new NextRequest("https://gallery.selfboot.cn" + path, {
    headers: { "Accept-Language": language },
  });
  const response = proxy(request);
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://gallery.selfboot.cn" + target);
});

test.each([
  "/images/algorithms/huffman/zh/banana.animated.webp",
  "/images/algorithms/huffman/en/banana.webp",
  "/images/algorithms/huffman_zh.webp",
])("serves the algorithm artwork at its original URL %s", path => {
  const response = proxy(new NextRequest("http://localhost" + path));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("location")).toBeNull();
});

test("an unrelated file path still returns 404", () => {
  const response = proxy(new NextRequest("http://localhost/images/algorithms-old/missing.webp"));
  expect(response.status).toBe(404);
});

test.each([".txt", ".txt%20"])("serves the IndexNow key at its public path %s", suffix => {
  const path = "/90d513c720ec40e3a57f488239db260c" + suffix;
  const response = proxy(new NextRequest("http://localhost" + path));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("location")).toBeNull();
});
