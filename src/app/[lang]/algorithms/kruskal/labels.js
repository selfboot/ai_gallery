export const edgeName = ({ from, to }) => from + "–" + to;
export const format = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
