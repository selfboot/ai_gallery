import { act, fireEvent, render, screen, within } from "@testing-library/react";
import Visualizer from "../content";
import { buildHuffman, EXAMPLES } from "../huffman";
import labels from "../en.json";
import chinese from "../zh.json";

const button = name => screen.getByRole("button", { name, exact: true });
const click = name => fireEvent.click(button(name));
const output = () => screen.getByRole("textbox", { name: labels.decodedText });

beforeEach(() => {
  jest.useFakeTimers();
  window.matchMedia = () => ({ matches: true });
});

afterEach(() => {
  jest.useRealTimers();
  delete window.matchMedia;
});

test("inspecting a codeword pauses a running decoder and resumes at the same bit", () => {
  render(<Visualizer labels={labels} />);
  click(labels.finish);
  click(labels.phases.decode);
  click(labels.play);
  for (let i = 0; i < 3; i++) act(() => jest.advanceTimersByTime(500));
  expect(output()).toHaveValue("BA");

  click("Trace B, code 10");
  act(() => jest.advanceTimersByTime(2000));
  expect(screen.getByRole("status")).toHaveTextContent("Bits read 3 / 9");
  expect(screen.getByRole("status")).toHaveTextContent("Its codeword is 10");
  expect(button("Trace B, code 10")).toHaveAttribute("aria-pressed", "true");
  expect(output()).toHaveValue("BA");

  click(labels.play);
  act(() => jest.advanceTimersByTime(500));
  expect(screen.getByRole("status")).toHaveTextContent("Bits read 4 / 9");
  expect(button("Trace B, code 10")).toHaveAttribute("aria-pressed", "false");
  click(labels.finish);
  expect(output()).toHaveValue("BANANA");
});

test("a single-symbol trace can be dismissed or stepped back without losing decoded text", () => {
  render(<Visualizer labels={labels} />);
  fireEvent.change(screen.getByLabelText(labels.source), { target: { value: "猫猫猫" } });
  click(labels.build);
  click(labels.phases.decode);
  click(labels.finish);
  click("Trace 猫, code 0");
  expect(screen.getByRole("status")).toHaveTextContent(labels.single.split("{")[0]);
  click("Trace 猫, code 0");
  expect(screen.getByRole("status")).toHaveTextContent("All 3 bits have been read");
  expect(output()).toHaveValue("猫猫猫");
  click("Trace 猫, code 0");
  click(labels.previous);
  expect(output()).toHaveValue("猫猫");
  expect(button("Trace 猫, code 0")).toHaveAttribute("aria-pressed", "false");
});

test("the mobile merge view can expand the tree and inspecting a codeword reveals the full path", () => {
  const observer = global.ResizeObserver;
  global.ResizeObserver = class {
    constructor(update) { this.update = update; }
    observe(el) {
      Object.defineProperty(el, "clientWidth", { value: 302 });
      this.update();
    }
    disconnect() {}
  };
  try {
    render(<Visualizer labels={labels} />);
    fireEvent.change(screen.getByLabelText(labels.source), { target: { value: "ABCDEFGHIJKLMNOP" } });
    click(labels.build);
    click(labels.finish);
    const diagram = screen.getByRole("img", { name: labels.diagram });
    const nodes = () => diagram.querySelectorAll("[data-node-id]");
    expect(nodes()).toHaveLength(3);
    expect(diagram).toHaveTextContent("A … H");
    expect(diagram).toHaveTextContent("I … P");
    click(labels.showFullTree);
    expect(nodes()).toHaveLength(31);
    click(labels.showMerge);
    expect(nodes()).toHaveLength(3);
    click("Trace A, code 0000");
    expect(nodes()).toHaveLength(31);
    expect(screen.getByRole("status")).toHaveTextContent("Its codeword is 0000");
    expect(screen.queryByRole("button", { name: labels.showFullTree })).not.toBeInTheDocument();
  } finally {
    global.ResizeObserver = observer;
  }
});

test("long multiline output keeps a fixed row count, scrolls to the latest symbol and rewinds", () => {
  const text = Array(128).fill("A").join("\n");
  render(<Visualizer labels={labels} />);
  fireEvent.change(screen.getByLabelText(labels.source), { target: { value: text } });
  click(labels.build);
  click(labels.finish);
  click(labels.phases.decode);
  const field = output();
  const rows = field.rows;
  expect(rows).toBeLessThanOrEqual(3);
  expect(field.readOnly).toBe(true);
  Object.defineProperty(field, "scrollHeight", { get: () => field.value.split("\n").length * 20 });
  click(labels.finish);
  expect(field).toHaveValue(text);
  expect(field.rows).toBe(rows);
  expect(field.scrollTop).toBe(128 * 20);
  click(labels.previous);
  expect(field).toHaveValue(text.slice(0, -1));
  click(labels.finish);
  click(labels.replay);
  expect(field).toHaveValue("");
});

test("encoding appends and rewinds a codeword, highlights its symbol, and scrubs to the complete stream", () => {
  render(<Visualizer labels={labels} />);
  const written = screen.getByRole("region", { name: labels.written });
  const tape = screen.getByRole("list", { name: labels.characters });
  expect(written.textContent).toBe("10");
  expect(tape.querySelector('[aria-current="step"]')).toHaveTextContent("B");
  const branch = id => screen.getByRole("img", { name: labels.diagram }).querySelector(`[data-child-id="${id}"] path[pathLength]`);
  // B's codeword traces root → internal node 3 → leaf 0. Both edges finish before the next character.
  expect(branch(3).style.animationDelay).toBe("0ms");
  expect(branch(0).style.animationDelay).toBe(branch(3).style.animationDuration);
  expect(parseFloat(branch(0).style.animationDelay) + parseFloat(branch(0).style.animationDuration)).toBeLessThan(500);
  click(labels.next);
  expect(written.textContent).toBe("100");
  expect(tape.querySelector('[aria-current="step"]')).toHaveTextContent("A");
  click("Trace N, code 11");
  expect(screen.getByRole("status")).toHaveTextContent("Symbols encoded 2 / 6");
  click(labels.previous);
  expect(written.textContent).toBe("10");
  expect(button("Trace N, code 11")).toHaveAttribute("aria-pressed", "false");
  fireEvent.change(screen.getByRole("slider", { name: labels.seek }), { target: { value: "6" } });
  expect(written.textContent).toBe("100110110");
  click(labels.replay);
  expect(written).toHaveTextContent("∅");
  act(() => jest.advanceTimersByTime(500));
  expect(written.textContent).toBe("10");
});

test("baseline changes and a long preset update full-text statistics independently of the playback cursor", () => {
  render(<Visualizer labels={labels} />);
  const compression = screen.getByRole("region", { name: labels.compression });
  expect(compression).toHaveTextContent("1.33:1");
  expect(compression).toHaveTextContent("25%");
  click(labels.utf8);
  expect(compression).toHaveTextContent("5.33:1");
  expect(compression).toHaveTextContent("81.25%");
  fireEvent.change(screen.getByRole("combobox", { name: labels.example }), { target: { value: "teahouse" } });
  const model = buildHuffman(EXAMPLES.teahouse);
  expect(screen.getByLabelText(labels.source)).toHaveValue(model.text);
  expect(within(compression).getByText(model.utf8Bytes * 8 + " bits")).toBeInTheDocument();
  click(labels.finish);
  expect(screen.getByRole("region", { name: labels.written }).textContent).toBe(model.bits);
  click(labels.phases.decode);
  click(labels.finish);
  expect(output()).toHaveValue(model.text);
});

test("choosing a stage applies a valid draft and preserves the previous model on an invalid draft", () => {
  render(<Visualizer labels={labels} />);
  const input = screen.getByLabelText(labels.source);
  fireEvent.change(input, { target: { value: "" } });
  click(labels.phases.decode);
  expect(screen.getByRole("alert")).toHaveTextContent(labels.errors.empty);
  expect(button(labels.phases.encode)).toHaveAttribute("aria-pressed", "true");
  fireEvent.change(input, { target: { value: "猫🐾猫" } });
  click(labels.phases.encode);
  expect(screen.getByRole("status")).toHaveTextContent("Symbols encoded 0 / 3");
  click(labels.finish);
  expect(screen.getByRole("region", { name: labels.written }).textContent).toBe(buildHuffman("猫🐾猫").bits);
});

test.each([
  ["en", "choirScale", "choirHum", "1.39:1", "2.19:1", "3.51:1"],
  ["zh", "drumMix", "drumPulse", "1.41:1", "2.23:1", "8.9:1"],
])("the %s comparison selects the corresponding text and uses the current baseline",
  (language, first, second, firstRatio, secondRatio, utf8Ratio) => {
    const t = language === "en" ? labels : chinese;
    render(<Visualizer labels={t} />);
    const samples = screen.getByRole("combobox", { name: t.example });
    fireEvent.change(samples, { target: { value: first } });
    const group = screen.getByRole("group", { name: t.pairTitle });
    const [firstChoice, secondChoice] = within(group).getAllByRole("button");
    expect(group.closest("details")).toHaveAttribute("open");
    expect(firstChoice).toHaveTextContent(firstRatio);
    expect(firstChoice).toHaveAttribute("aria-pressed", "true");
    expect(secondChoice).toHaveTextContent(secondRatio);
    fireEvent.click(secondChoice);
    expect(samples).toHaveValue(second);
    expect(screen.getByLabelText(t.source)).toHaveValue(EXAMPLES[second]);
    expect(secondChoice).toHaveAttribute("aria-pressed", "true");
    click(t.utf8);
    expect(secondChoice).toHaveTextContent(utf8Ratio);
    expect(screen.getByLabelText(t.source)).toHaveValue(EXAMPLES[second]);
  }
);
