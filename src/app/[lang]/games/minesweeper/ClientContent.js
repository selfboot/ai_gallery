"use client";
import dynamic from "next/dynamic";
const Content = dynamic(() => import("./content"), {
  ssr: false,
  loading: () => (
    <div aria-hidden="true" className="flex min-h-[450px] justify-center pt-11 lg:w-4/5">
      <div className="h-fit w-4/5 max-w-96 rounded bg-gray-100 p-4">
        <div className="mb-3 h-10 rounded-sm bg-gray-200" />
        <div
          className="aspect-square border border-gray-200"
          style={{
            backgroundImage: "linear-gradient(to right, #e5e7eb 1px, transparent 1px), linear-gradient(to bottom, #e5e7eb 1px, transparent 1px)",
            backgroundSize: "calc(100% / 9) calc(100% / 9)",
          }}
        />
      </div>
    </div>
  ),
});
export default function ClientContent(props) {
  return <Content {...props} />;
}
