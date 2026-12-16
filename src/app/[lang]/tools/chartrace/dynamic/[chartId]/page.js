import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dynamicChartConfigs } from '../../dynamicChartConfigs';
import CommonComments from "@/app/components/GiscusComments";
import DynamicChart from './ClientContent';
import { getDictionary } from "@/app/dictionaries";
import { PageMeta } from "@/app/components/Meta";
import Papa from 'papaparse';
import { racechartFiles } from "@/generated/racechart-data";
import { ScopedI18nProvider } from "@/app/i18n/scoped";
import MobileToolAd from "@/app/components/MobileToolAd";

export const dynamicParams = false;

export async function generateStaticParams() {
  return dynamicChartConfigs.flatMap((config) => 
    ['en', 'zh'].map((lang) => ({
      lang,
      chartId: config.id,
    }))
  );
}

async function fetchChartData(dataFile, config) {
  try {
    const content = racechartFiles[dataFile];
    if (!content) {
      throw new Error(`Race chart data file not found: ${dataFile}`);
    }

    let parsedData;

    if (dataFile.endsWith('.json')) {
      parsedData = JSON.parse(content);
    } else if (dataFile.endsWith('.csv')) {
      parsedData = Papa.parse(content, { header: true, skipEmptyLines: true }).data;
    } else {
      throw new Error("Unsupported file format");
    }

    
    if (Array.isArray(parsedData) && parsedData.length > 1) {
      if (dataFile.endsWith('.json')) {
        return parsedData;
      }
      // 获取列名
      const headers = Object.keys(parsedData[0]);
      // 找到时间和值列的索引
      const timeIndex = headers.indexOf(config.columns.time);
      const valueIndex = headers.indexOf(config.columns.value);

      // 处理数据格式
      const processedData = parsedData.map(row => {
        const processedRow = headers.map((header, index) => {
          if (index === timeIndex || index === valueIndex) {
            return Number(row[header]);
          }
          return row[header];
        });
        return processedRow;
      });

      return [headers, ...processedData];
    } else {
      throw new Error("Invalid data format");
    }
  } catch (error) {
    console.error("Error loading data:", error);
    return null;
  }
}

export async function generateMetadata(props) {
  const params = await props.params;

  const {
    chartId,
    lang
  } = params;

  const dict = await getDictionary(lang);
  const chartConfig = dynamicChartConfigs.find((c) => c.id === chartId);

  if (chartConfig) {
    return PageMeta({
      title: dict.seo.chartrace[chartId]?.title || chartConfig.title,
      description: dict.seo.chartrace[chartId]?.description || chartConfig.description,
      keywords: dict.seo.chartrace[chartId]?.keywords || chartConfig.keywords,
      canonicalUrl: `https://gallery.selfboot.cn/${lang}/tools/chartrace/dynamic/${chartId}`,
      publishedDate: chartConfig.publishedDate || "2024-10-01T02:00:00.000Z",
      updatedDate: chartConfig.updatedDate || "2024-10-03T09:00:00.000Z",
    });
  }
}

export default async function DynamicChartPage(props) {
  const params = await props.params;
  const { chartId, lang } = params;
  const config = dynamicChartConfigs.find((c) => c.id === chartId);

  if (!config) notFound();

  const chartData = await fetchChartData(config.dataFile, config);
  if (!chartData) throw new Error(`Invalid chart data for ${chartId}`);

  const dict = await getDictionary(lang);
  const chart = dict.chartrace[chartId];
  return (
    <div>
      <h1 className="my-4 text-3xl font-bold text-gray-800">{chart.title}</h1>
      <nav className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-blue-700">
        <Link href={`/${lang}/tools/chartrace/dynamic`}>{dict.dynamicChartsIndexTitle}</Link>
        <a href={config.downloadUrl || `/racechart/${config.dataFile}`} download>
          {lang === "en" ? "Download data" : "下载数据"} ({config.dataFile.split(".").pop().toUpperCase()})
        </a>
        <Link href={`/${lang}/tools/chartrace`}>{dict.personalGenerate}</Link>
      </nav>
      <p className="mb-8 leading-7">{chart.intro}</p>
      <ScopedI18nProvider locale={lang} scope="tools/chartrace/dynamic/[chartId]"><DynamicChart config={config} initialData={chartData} /></ScopedI18nProvider>
      <MobileToolAd className="mt-8" />
      <CommonComments lang={lang} />
    </div>
  );
}
