/** @jest-environment node */
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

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
