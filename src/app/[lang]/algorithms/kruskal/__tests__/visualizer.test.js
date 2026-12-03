import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server.node";
import KruskalVisualizer from "../content";
import labels from "../en.json";

const button = name => screen.getByRole("button", { name });

test("the server-rendered graph has an accessible name and hydrates without recovering", async () => {
  const app = <KruskalVisualizer labels={labels} />;
  const container = document.createElement("div");
  container.innerHTML = renderToString(app);
  expect(container.querySelector("svg[role=img]")).toHaveAccessibleName(/Selected edges: none/);
  const onRecoverableError = jest.fn();
  let root;
  await act(async () => { root = hydrateRoot(container, app, { onRecoverableError }); });
  expect(onRecoverableError).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

test("clicking a candidate, stepping back and replaying keep the graph and results in sync", () => {
  jest.useFakeTimers();
  try {
    render(<KruskalVisualizer labels={labels} />);
    fireEvent.click(button(/A–C/));
    expect(screen.getByText(/The route A → B → C already/)).toBeVisible();
    expect(screen.getByRole("img").querySelector("polyline")).toBeInTheDocument();
    fireEvent.click(button("Previous step"));
    expect(screen.getByRole("img").querySelector("polyline")).toBeNull();
    fireEvent.click(button("Play"));
    act(() => jest.advanceTimersByTime(950));
    act(() => jest.advanceTimersByTime(950));
    expect(screen.getByText("Minimum spanning tree complete")).toBeVisible();
    expect(button("Next step")).toBeDisabled();
    fireEvent.click(button("Replay"));
    expect(screen.getByText("Step 0 / 4")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Example"), { target: { value: "ties" } });
    act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByText("Step 0 / 3")).toBeVisible();
    fireEvent.click(button(/B–C/));
    expect(screen.getAllByText("Not needed")).toHaveLength(2);
  } finally {
    jest.useRealTimers();
  }
});

test("editing reports errors, applies a new graph and preserves it when switching examples", () => {
  render(<KruskalVisualizer labels={labels} />);
  fireEvent.click(button("Edit graph"));
  fireEvent.click(button("Edge list"));
  const input = screen.getByLabelText("Undirected edges and weights");
  fireEvent.change(input, { target: { value: "A B 1\nB A 2" } });
  fireEvent.click(button("Apply and restart"));
  expect(screen.getByRole("alert")).toHaveTextContent("Line 2");
  fireEvent.change(input, { target: { value: "A B -4" } });
  fireEvent.click(button("Apply and restart"));
  fireEvent.click(button("Next step"));
  expect(screen.getByText("Minimum spanning forest complete")).toBeVisible();
  expect(screen.getByText(/components remaining: 3/)).toBeVisible();
  const select = screen.getByLabelText("Example");
  fireEvent.change(select, { target: { value: "villages" } });
  fireEvent.change(select, { target: { value: "custom" } });
  expect(screen.getByText("Step 0 / 1")).toBeVisible();
  fireEvent.click(button("Edit graph"));
  fireEvent.click(button("Edge list"));
  expect(screen.getByLabelText("Undirected edges and weights")).toHaveValue("A B -4");
});

test("generating restarts the timer, checks every candidate and replays the same large graph", () => {
  jest.useFakeTimers();
  try {
    render(<KruskalVisualizer labels={labels} />);
    const choose = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
    choose("Vertices", "24");
    choose("Edge density", "dense");
    choose("Speed", "4");
    fireEvent.click(button("Generate & play"));
    expect(screen.getByLabelText("Example")).toHaveValue("random");
    expect(screen.getByText("24 vertices · 53 candidate edges")).toBeVisible();
    act(() => jest.advanceTimersByTime(200));
    fireEvent.click(button("Generate & play"));
    act(() => jest.advanceTimersByTime(100));
    expect(screen.getByText("Step 0 / 53")).toBeVisible();
    act(() => jest.advanceTimersByTime(140));
    fireEvent.click(button("Pause"));
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText("Step 1 / 53")).toBeVisible();

    const candidates = () => screen.getByRole("complementary", { name: "Candidate edges" }).querySelectorAll("ol button");
    const weights = () => Array.from(candidates(), row => [row.children[0].textContent, row.children[1].textContent]);
    const graphWeights = weights();
    fireEvent.click(button("Play"));
    for (let i = 1; i < 53; i++) act(() => jest.advanceTimersByTime(240));
    expect(screen.getByText("Minimum spanning tree complete")).toBeVisible();
    expect(screen.getByText("Edges selected: 23")).toBeVisible();
    expect(candidates()[52]).toHaveAttribute("aria-current", "step");
    expect(button("Next step")).toBeDisabled();
    fireEvent.click(button("Replay"));
    expect(screen.getByText("Step 0 / 53")).toBeVisible();
    expect(weights()).toEqual(graphWeights);
    choose("Example", "villages");
    choose("Example", "random");
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText("Step 0 / 53")).toBeVisible();
    expect(weights()).toEqual(graphWeights);

    fireEvent.click(button("Edit graph"));
    fireEvent.click(button("Edge list"));
    expect(screen.getByLabelText("Vertices")).toHaveValue("24");
    expect(screen.getByLabelText("Undirected edges and weights").value.trim().split("\n")).toHaveLength(53);
    fireEvent.click(button("Apply and restart"));
    expect(screen.getByLabelText("Example")).toHaveValue("custom");
    expect(weights()).toEqual(graphWeights);
  } finally {
    jest.useRealTimers();
  }
});

test("all 261 weights stay on their edges from the first step through the last at 16×", () => {
  jest.useFakeTimers();
  try {
    render(<KruskalVisualizer labels={labels} />);
    fireEvent.change(screen.getByLabelText("Vertices"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Edge density"), { target: { value: "dense" } });
    fireEvent.change(screen.getByLabelText("Speed"), { target: { value: "16" } });
    fireEvent.click(button("Generate & play"));
    const rows = screen.getByRole("complementary", { name: "Candidate edges" }).querySelectorAll("ol button");
    expect(rows).toHaveLength(261);
    const svg = screen.getByRole("img");
    expect(svg.querySelectorAll("[data-vertex]")).toHaveLength(100);
    const candidates = Array.from(rows, row => [row.children[0].textContent.replace("–", "-"), row.children[1].textContent]);
    const weights = () => Array.from(svg.querySelectorAll("g[data-edge]"), g => [g.dataset.edge, g.textContent]);
    const positions = () => Array.from(svg.querySelectorAll("g[data-edge]"), g => g.getAttribute("transform"));
    expect(weights()).toEqual(candidates);
    const initial = positions();
    fireEvent.click(rows[259]);
    expect(positions()).toEqual(initial);
    expect(svg.querySelector('g[aria-current="step"]')).toHaveAttribute("data-edge", candidates[259][0]);
    fireEvent.click(button("Play"));
    act(() => jest.advanceTimersByTime(60));
    expect(screen.getByText("Step 261 / 261")).toBeVisible();
    expect(screen.getByText("Edges selected: 99")).toBeVisible();
    expect(weights()).toEqual(candidates);
    expect(positions()).toEqual(initial);
    fireEvent.click(button("Zoom in"));
    expect(weights()).toEqual(candidates);
    expect(positions()).not.toEqual(initial);
    expect(button("Replay")).toBeEnabled();
  } finally {
    jest.useRealTimers();
  }
});
