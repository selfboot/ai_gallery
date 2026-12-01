import CalculatorPage from "@/app/[lang]/tools/datecalculator/CalculatorPage";
import { createToolMetadata } from "@/app/[lang]/tools/toolMetadata";

export function generateMetadata() {
  return createToolMetadata("datecalculator", "zh-TW");
}

export default function Page() {
  return <CalculatorPage lang="zh-TW" />;
}
