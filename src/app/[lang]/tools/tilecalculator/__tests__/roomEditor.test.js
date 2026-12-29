import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import RoomEditor from "../RoomEditor";
import { roomGeometry } from "../roomGeometry";
import { measure, units } from "../measurements";
import { changeUnits } from "../tileLayout";
import en from "@/app/dictionaries/en.json";

function Editor() {
  const [data, setData] = useState({ unit: "metric", room: { width: "4", height: "3", margin: "0" }, plans: [] });
  const { room, unit } = data;
  const scale = units[unit].roomScale;
  const result = roomGeometry(room, measure(room.width, scale), measure(room.height, scale), 0, scale);
  const tr = (name, values = {}) => en["tilecalculator_" + name].replace(/{{(\w+)}}/g, (_, key) => values[key]);
  return <>
    <input aria-label="Room width" value={room.width}
      onChange={e => setData({ ...data, room: { ...room, width: e.target.value } })} />
    <button onClick={() => setData(changeUnits(data, unit === "metric" ? "imperial" : "metric"))}>Change units</button>
    <RoomEditor room={room} update={patch => setData({ ...data, room: { ...room, ...patch } })} unit={unit} tr={tr} />
    <output>{result.error || result.area / 1e12}</output>
  </>;
}
const area = () => screen.getByRole("status").textContent;
const click = name => fireEvent.click(screen.getByRole("button", { name }));
const fill = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

test("L and U dimensions and exclusions are independently editable", () => {
  render(<Editor />);
  click("L-shape");
  fill("Notch width", "2");
  fill("Notch depth", "1");
  expect(area()).toBe("10");
  click("U-shape");
  fill("From left", "3");
  expect(area()).toBe("badNotch");
  expect(screen.getByLabelText("From left")).toHaveAttribute("aria-invalid", "true");
  fill("From left", "1");
  expect(screen.getByLabelText("From left")).toHaveAttribute("aria-invalid", "false");
  expect(area()).toBe("10");
  click("Add Column");
  fill("Column 1 From left", "1");
  fill("Column 1 From top", "1");
  fill("Column 1 Width", "1");
  fill("Column 1 Height", "1");
  expect(area()).toBe("9");
  click("Add Drain");
  fill("Drain 2 From left", "2");
  fill("Drain 2 From top", "2");
  fill("Drain 2 Diameter", "0.2");
  expect(Number(area())).toBeCloseTo(9 - Math.PI * 0.01, 4);
  fill("Drain 2 Shape", "rect");
  expect(area()).toBe("8.98");
  click("Remove exclusion 1");
  click("Remove exclusion 1");
  expect(area()).toBe("10");
});

test("places the next doorway on a clear part of the floor edge", () => {
  render(<Editor />);
  click("Add Door");
  expect(Number(area())).toBeCloseTo(12 - 0.9 * 2.1);
  click("Add Door");
  expect(Number(area())).toBeCloseTo(12 - 2 * 0.9 * 2.1);
});

test("shrinking the room identifies the overflowing exclusion and unit switches preserve its correction", () => {
  render(<Editor />);
  click("Add Window");
  fill("Window 1 From left", "2.8");
  expect(area()).toBe("10.56");
  fill("Room width", "3");
  expect(area()).toBe("badOpening");
  expect(screen.getByLabelText("Window 1 From left")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("Window 1 From top")).toHaveAttribute("aria-invalid", "false");
  fill("Window 1 From left", "1.8");
  expect(area()).toBe("7.56");
  click("L-shape");
  fill("Notch position", "bl");
  const original = area();
  for (let i = 0; i < 4; i++) {
    click("Change units");
    expect(area()).toBe(original);
  }
  expect(screen.getByLabelText("Window 1 From left")).toHaveValue("1.8");
  expect(screen.getByLabelText("Window 1 From left")).toHaveAttribute("aria-invalid", "false");
  expect(screen.getByLabelText("Notch position")).toHaveValue("bl");
});

test("a wide L-shaped notch fits when moving to U and preserves a valid custom offset", () => {
  render(<Editor />);
  click("L-shape");
  fill("Notch width", "3.2");
  click("U-shape");
  expect(screen.getByLabelText("From left")).toHaveValue("0.4");
  expect(area()).toBe("7.2");
  fill("From left", "0.25");
  click("L-shape");
  click("U-shape");
  expect(screen.getByLabelText("From left")).toHaveValue("0.25");
  click("L-shape");
  fill("Notch width", "3.9");
  click("U-shape");
  expect(screen.getByLabelText("From left")).toHaveValue("0.05");
  expect(area()).toBe("6.15");
});

test("turning the notch clips a column only where the room still contains it", () => {
  render(<Editor />);
  click("Add Column");
  fill("Column 1 From left", "1.7");
  fill("Column 1 From top", "0");
  click("U-shape");
  expect(area()).toBe("9.6");
  fill("Notch position", "bottom");
  expect(area()).toBe("9.51");
  click("L-shape");
  fill("Column 1 From left", "0");
  for (const corner of ["tl", "bl", "br", "tr"]) {
    fill("Notch position", corner);
    expect(area()).toBe(corner === "tl" ? "9.6" : "9.51");
  }
  click("U-shape");
  expect(screen.getByLabelText("Notch position")).toHaveValue("bottom");
  click("Draw");
  click("Example");
  expect(area()).toBe("11.19");
});

test("numeric edits form one undo step and survive a unit change and shape switch", () => {
  render(<Editor />);
  click("Draw");
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  click("Example");
  const original = area();
  fireEvent.click(screen.getByText(/Edit coordinates/));
  const input = screen.getByLabelText("Point 2 X");
  fireEvent.focus(input);
  fill("Point 2 X", "2");
  fill("Point 2 X", "2.25");
  fireEvent.blur(input);
  expect(area()).not.toBe(original);
  click("Change units");
  click("Rectangle");
  click("Draw");
  click("Undo");
  expect(area()).toBe(original);
  click("Change units");
  expect(screen.getByLabelText("Point 2 X")).toHaveValue("2.8");
  fill("Room width", "3.5");
  expect(area()).toBe("badPolygon");
  expect(screen.getByLabelText("Point 3 X")).toHaveAttribute("aria-invalid", "true");
  fill("Room width", "4");
  expect(area()).toBe(original);
  fireEvent.focus(screen.getByLabelText("Point 2 X"));
  fireEvent.blur(screen.getByLabelText("Point 2 X"));
  click("Undo");
  expect(area()).toBe("openPolygon");
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("adding a vertex to a closed outline keeps the outline valid until the new point moves", () => {
  render(<Editor />);
  click("Draw");
  click("Example");
  const original = area();
  fireEvent.click(screen.getByText(/Edit coordinates/));
  click("Add point");
  expect(area()).toBe(original);
  expect(screen.getByLabelText("Point 6 X")).toHaveValue("0");
  expect(screen.getByLabelText("Point 6 Y")).toHaveValue("1.5");
  click("Undo");
  expect(screen.queryByLabelText("Point 6 X")).toBeNull();
  expect(area()).toBe(original);
});

test("pointer drawing closes at the start, adjusts a vertex by dragging and supports undo", () => {
  render(<Editor />);
  click("Draw");
  const svg = screen.getByRole("group", { name: "Draw" });
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 208 });
  svg.setPointerCapture = jest.fn();
  const send = (target, name, x, y) => fireEvent(target, new MouseEvent(name, {
    clientX: x, clientY: y, button: 0, bubbles: true,
  }));
  for (const [x, y] of [[27,12],[273,12],[273,196],[27,196]]) send(svg, "pointerdown", x, y);
  expect(area()).toBe("openPolygon");
  send(svg.querySelector('[data-vertex="0"]'), "pointerdown", 27, 12);
  send(svg, "pointerup", 27, 12);
  expect(area()).toBe("12");
  send(svg.querySelector('[data-vertex="1"]'), "pointerdown", 273, 12);
  send(svg, "pointermove", 150, 12);
  send(svg, "pointercancel", 150, 12);
  expect(area()).toBe("12");
  send(svg.querySelector('[data-vertex="1"]'), "pointerdown", 273, 12);
  send(svg, "pointermove", 150, 12);
  send(svg, "pointerup", 150, 12);
  expect(area()).toBe("9");
  click("Undo");
  expect(area()).toBe("12");
  click("Clear");
  expect(area()).toBe("openPolygon");
  click("Undo");
  expect(area()).toBe("12");
});

test("numeric entry works without pointer drawing, including corrections to a self-crossing outline", () => {
  render(<Editor />);
  click("Draw");
  fireEvent.click(screen.getByText(/Edit coordinates/));
  for (let i = 0; i < 4; i++) click("Add point");
  fill("Point 2 X", "4");
  fill("Point 3 Y", "3");
  fill("Point 4 X", "0");
  click("Close outline");
  expect(area()).toBe("12");
  fill("Point 2 Y", "3");
  fill("Point 3 Y", "0");
  expect(area()).toBe("badPolygon");
  click("Remove point 3");
  expect(area()).toBe("6");
});
