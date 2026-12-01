import CalculatorPage from "./CalculatorPage";
import { createToolMetadata } from "../toolMetadata";

export async function generateMetadata({ params }) {
  return createToolMetadata("datecalculator", (await params).lang);
}

export default async function Page({ params }) {
  return <CalculatorPage lang={(await params).lang} />;
}
