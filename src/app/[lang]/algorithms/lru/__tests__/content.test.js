import { act, fireEvent, render, screen } from "@testing-library/react";
import LRUVisualizer from "../content";
import labels from "../en.json";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("custom keys, queued clicks, direct node access, replay and single steps share one timeline", () => {
  const { container } = render(<LRUVisualizer labels={labels} />);
  const keys = () => Array.from(container.querySelectorAll("[data-node] strong"), (n) => n.textContent);
  const click = (name) => fireEvent.click(screen.getByRole("button", { name, exact: true }));
  const finish = () => {
    for (let i = 0; i < 80 && screen.queryByRole("button", { name: "Pause" }); i++) {
      act(() => jest.advanceTimersByTime(1050));
    }
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  };
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " 猫 " } });
  click("Access");
  click("A");
  click("B");
  finish();
  expect(keys()).toEqual(["B", "A", "猫"]);
  fireEvent.click(container.querySelector('[data-entry="1"]'));
  click("D");
  finish();
  expect(keys()).toEqual(["D", "猫", "B"]);
  expect(container.querySelectorAll("svg path[marker-end]")).toHaveLength(3);
  click("Replay");
  click("Pause");
  expect(keys()).toEqual([]);
  click("Next");
  expect(container.querySelector("[data-phase]").dataset.phase).toBe("miss");
  click("Previous");
  expect(keys()).toEqual([]);
  click("Access history 2 · A");
  click("E");
  finish();
  expect(keys()).toEqual(["E", "A", "猫"]);
  expect(screen.queryByRole("button", { name: "Access history 5 · D" })).toBeNull();
});

test("random requests queue, branch and replay using the originally generated keys", () => {
  const { container } = render(<LRUVisualizer labels={labels} />);
  const click = (name) => fireEvent.click(screen.getByRole("button", { name, exact: true }));
  const history = () =>
    [...container.querySelectorAll("button[aria-label^='Access history']")].map((b) => b.textContent);
  fireEvent.change(screen.getByLabelText("Cache capacity"), { target: { value: "32" } });
  click("Random access");
  click("Random sequence (34)");
  const original = history();
  expect(original).toHaveLength(35);
  expect(new Set(original.slice(1)).size).toBe(33);
  click("Replay");
  click("Pause");
  expect(history()).toEqual(original);
  click("Next");
  expect(container.querySelector("code").textContent).toContain(JSON.stringify(original[0]));
  click("Access history 2 · " + original[1]);
  click("Random access");
  expect(history()).toHaveLength(3);
  expect(history().slice(0, 2)).toEqual(original.slice(0, 2));
});
