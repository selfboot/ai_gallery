import { fireEvent, render, screen, within } from "@testing-library/react";
import KruskalVisualizer from "../content";
import { vertexNames } from "../kruskal";
import labels from "../en.json";

// jsdom has SVG geometry and dialog markup, but does not implement pointer capture or modal display.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterAll(() => {
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
});
const button = name => screen.getByRole("button", { name });
const vertex = id => button("Vertex " + id);
const canvas = () => screen.getByRole("group", { name: "Graph canvas" });
function measure() {
  canvas().getBoundingClientRect = () => ({ left: 10, top: 20, width: 510, height: 242 });
}
function edit() {
  fireEvent.click(button("Edit graph"));
  measure();
}
function pointer(target, type, x, y) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x + 10, clientY: y + 20, button: 0 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  fireEvent(target, event);
}
function tap(target, x, y) {
  pointer(target, "pointerdown", x, y);
  pointer(canvas(), "pointerup", x, y);
}
function expectPosition(element, x, y) {
  const transform = element.getAttribute("transform");
  const [left, top] = transform.slice("translate(".length, -1).split(" ").map(Number);
  expect(left).toBeCloseTo(x);
  expect(top).toBeCloseTo(y);
}
function saveWeight(text) {
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByRole("textbox", { name: "Weight" }), { target: { value: text } });
  fireEvent.click(dialog.getByRole("button", { name: "Save edge" }));
}

test("draws a graph from scratch, updates reversed edges once, and plays the drawn weights", () => {
  render(<KruskalVisualizer labels={labels} />);
  edit();
  fireEvent.click(button("Start from blank"));
  expect(button("Apply and restart")).toBeDisabled();
  tap(canvas(), 70, 70); tap(canvas(), 220, 100); tap(canvas(), 400, 175);
  tap(vertex("A"), 70, 70); tap(vertex("B"), 220, 100);
  saveWeight("1.5");
  expect(screen.getByRole("alert")).toHaveTextContent("−999 to 999");
  saveWeight("2");
  tap(vertex("B"), 220, 100); tap(vertex("A"), 70, 70);
  expect(screen.getByRole("textbox", { name: "Weight" })).toHaveValue("2");
  saveWeight("−２");
  tap(vertex("B"), 220, 100); tap(vertex("C"), 400, 175); saveWeight("0");
  tap(vertex("A"), 70, 70); tap(vertex("C"), 400, 175); saveWeight("7");
  expect(canvas().querySelectorAll("line[data-edge]")).toHaveLength(3);
  expect(Array.from(canvas().querySelectorAll("g[data-edge] text"), text => text.textContent)).toEqual(["-2", "0", "7"]);
  fireEvent.click(button("Apply and restart"));
  fireEvent.click(button("Next step")); fireEvent.click(button("Next step"));
  expect(screen.getByText("Minimum spanning tree complete")).toBeVisible();
  expect(screen.getByText("Total cost").parentElement).toHaveTextContent("-2");
  expectPosition(screen.getByRole("img").querySelector('[data-vertex="C"]'), 400, 175);
});

test("drag clamps coordinates and never selects an endpoint, adds a vertex, or changes a weight", () => {
  render(<KruskalVisualizer labels={labels} />);
  edit();
  fireEvent.click(button("Start from blank"));
  tap(canvas(), 80, 60); tap(canvas(), 240, 140);
  tap(vertex("A"), 80, 60);
  pointer(vertex("B"), "pointerdown", 245, 145);
  pointer(canvas(), "pointermove", 370, 150);
  expectPosition(vertex("B"), 365, 145);
  pointer(canvas(), "pointerup", 610, 330);
  expectPosition(vertex("B"), 487, 219);
  expect(vertex("A")).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("dialog")).toBeNull();
  pointer(canvas(), "pointerdown", 120, 160);
  pointer(canvas(), "pointermove", 190, 160);
  pointer(canvas(), "pointerup", 120, 160);
  pointer(vertex("B"), "pointerdown", 487, 219);
  pointer(canvas(), "pointercancel", 487, 219);
  pointer(canvas(), "pointerup", 487, 219);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(canvas().querySelectorAll("[data-vertex]")).toHaveLength(2);
  fireEvent.keyDown(vertex("B"), { key: "Enter" });
  saveWeight("5");
  fireEvent.keyDown(vertex("B"), { key: "ArrowLeft" });
  expect(Number(canvas().querySelector('line[data-edge="A-B"]').getAttribute("x2"))).toBeCloseTo(477);
  expect(button(/Edit A–B, Weight 5/)).toBeVisible();
  fireEvent.click(button("Apply and restart"));
  fireEvent.click(button("Next step"));
  expect(screen.getByText("Total cost").parentElement).toHaveTextContent("5");
});

test("preserves existing positions between editors, blocks invalid text, and cancels the entire draft", () => {
  render(<KruskalVisualizer labels={labels} />);
  fireEvent.click(button("Next step"));
  edit();
  fireEvent.keyDown(vertex("A"), { key: "ArrowRight" });
  const position = vertex("A").getAttribute("transform");
  fireEvent.click(button("Edge list"));
  const input = screen.getByRole("textbox", { name: labels.edgeList });
  fireEvent.change(input, { target: { value: "A B 1\nB A 2" } });
  fireEvent.click(button("Back to canvas"));
  expect(screen.getByRole("alert")).toHaveTextContent("Line 2");
  fireEvent.change(input, { target: { value: "A B -3" } });
  fireEvent.change(screen.getByLabelText(labels.nodeCount), { target: { value: String(vertexNames.length) } });
  fireEvent.click(button("Back to canvas")); measure();
  tap(canvas(), 30, 30);
  expect(vertex("A")).toHaveAttribute("transform", position);
  expect(canvas().querySelectorAll("[data-vertex]")).toHaveLength(vertexNames.length);
  expect(screen.getByRole("status")).toHaveTextContent("All 100 vertices");
  fireEvent.click(button(/Edit A–B, Weight -3/));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove edge" }));
  expect(canvas().querySelectorAll("line[data-edge]")).toHaveLength(0);
  fireEvent.click(button("Cancel"));
  expect(screen.getByText("Step 1 / 4")).toBeVisible();
  expect(screen.getByLabelText("Example")).toHaveValue("villages");
  expect(screen.getByRole("img").querySelector('[data-vertex="A"]').getAttribute("transform")).not.toBe(position);
});

test("dismissing a weight dialog returns keyboard focus to its edge", () => {
  render(<KruskalVisualizer labels={labels} />);
  edit();
  const edge = button(/Edit A–B, Weight 1/);
  edge.focus();
  fireEvent.click(edge);
  const dialog = screen.getByRole("dialog");
  within(dialog).getByRole("textbox").focus();
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(edge).toHaveFocus();
});

test("canvas taps edit the full endpoint names in a 100-vertex graph", () => {
  render(<KruskalVisualizer labels={labels} />);
  edit();
  fireEvent.click(button("Edge list"));
  fireEvent.change(screen.getByLabelText(labels.nodeCount), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText(labels.edgeList), { target: { value: "A BC 2\nC AB 3\nAA CV 4" } });
  fireEvent.click(button("Back to canvas")); measure();
  expect(canvas().querySelectorAll("g[data-edge] text")).toHaveLength(3);
  tap(canvas().querySelector('g[data-edge="AA-CV"] text'), 80, 60);
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Edit AA–CV");
  saveWeight("-4");
  tap(vertex("BC"), 100, 60);
  expect(canvas().querySelector('g[data-edge="AA-CV"] text')).toHaveTextContent("-4");
  tap(vertex("A"), 70, 70);
  saveWeight("6");
  fireEvent.click(button("Zoom in"));
  expect(button("Fit graph")).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(button("Edge list"));
  const lines = screen.getByLabelText(labels.edgeList).value.split("\n");
  expect(lines.sort()).toEqual(["A BC 6", "AA CV -4", "C AB 3"]);
  fireEvent.click(button("Apply and restart"));
  fireEvent.click(button(/C–AB/));
  expect(screen.getByText("Total cost").parentElement).toHaveTextContent("-1");
});
