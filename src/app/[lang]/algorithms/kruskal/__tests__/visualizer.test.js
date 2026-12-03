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
