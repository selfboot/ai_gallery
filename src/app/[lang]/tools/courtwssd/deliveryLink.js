// A delivery SMS can also contain the court homepage after the document link.
export function extractDeliveryLink(input) {
  const urls = input.match(/https?:\/\/[^\s\u3000-\u303f\uff00-\uffef\u4e00-\u9fff<>"']+/gi) || [];
  return urls.find((url) => /[?&]sdbh=/i.test(url)) || urls[0] || "";
}
