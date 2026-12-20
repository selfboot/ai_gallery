export function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\s_\-:：.。]/g, "");
}

function chineseLevel(value) {
  const map = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
  };
  return map[value] || null;
}

export function inferParagraphRole(style) {
  const normalized = normalizeName(`${style.styleId} ${style.name}`);
  const normalizedName = normalizeName(style.name);
  const outlineLevel = style.outlineLevel === "" ? NaN : Number(style.outlineLevel);
  if (Number.isInteger(outlineLevel) && outlineLevel >= 0 && outlineLevel <= 5) {
    return `heading${outlineLevel + 1}`;
  }

  const headingMatch = normalized.match(/(?:heading|标题|標題|h)([1-6一二三四五六])/);
  if (headingMatch) {
    const level = Number(headingMatch[1]) || chineseLevel(headingMatch[1]);
    if (level >= 1 && level <= 6) return `heading${level}`;
  }

  if (style.isDefault || /^(normal|正文|bodytext|body)$/.test(normalizedName || normalized)) return "normal";
  if (/^(title|标题|標題)$/.test(normalizedName)) return "title";
  if (/subtitle|副标题|副標題/.test(normalizedName || normalized)) return "subtitle";
  if (/listbullet|bulletlist|bulleted|项目符号|項目符號|无序列表|無序列表/.test(normalized)) return "listBullet";
  if (/listnumber|numberedlist|编号列表|編號列表|有序列表|编号|編號/.test(normalized)) return "listNumber";
  if (/callout|alert|warning|notice|attention|caution|提醒|注意|警告|风险|風險/.test(normalized)) {
    return "callout";
  }
  if (/infobox|information|info|提示|信息|说明|說明/.test(normalized)) return "info";
  if (/note|备注|備註|注释|註釋/.test(normalized)) return "note";
  if (/quote|引用/.test(normalized)) return "quote";
  return "";
}

export function inferCharacterRole(style) {
  const normalized = normalizeName(`${style.styleId} ${style.name}`);
  if (/strong|强调|emphasis|加粗/.test(normalized)) return "strong";
  if (/subtle|minor|弱/.test(normalized)) return "subtle";
  if (/hyperlink|超链接|超連結/.test(normalized)) return "hyperlink";
  return "";
}

export function choosePreferredTableStyleId(tableStyles) {
  if (!tableStyles.length) return "";
  const isNormalTable = (style) => [style.styleId, style.name].some(
    value => /^(normaltable|tablenormal|普通表格|正文表格)$/.test(normalizeName(value))
  );
  const ranked = tableStyles
    .filter((style) => style.styleId && !isNormalTable(style))
    .map((style) => {
      const normalized = normalizeName(`${style.styleId} ${style.name}`);
      let score = 0;
      if (/template/.test(normalized)) score += 5;
      if (/grid|网格|網格/.test(normalized)) score += 4;
      if (/light|shading|accent|强调|強調/.test(normalized)) score += 2;
      if (/table|表格/.test(normalized)) score += 1;
      return { ...style, score };
    })
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.styleId || "";
}
