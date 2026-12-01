import { act, fireEvent, render, screen } from "@testing-library/react";
import Visualizer from "../content";
import labels from "../en.json";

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
  click(labels.decode);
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
  click(labels.decode);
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
  click(labels.decode);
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
