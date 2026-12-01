import { calculateRange, parseDate, readBatch, resultRows, splitMonths } from "../logic";

test.each([
  ["2024-06-19", "2024-07-05", true, 17, [12, 5]],
  ["2024-06-19", "2024-07-05", false, 16, [12, 4]],
  ["2024-02-28", "2024-03-01", true, 3, [2, 1]],
  ["2023-02-28", "2023-03-01", false, 1, [1]],
  ["2024-12-31", "2025-01-01", true, 2, [1, 1]],
  ["2024-03-09", "2024-03-11", true, 3, [3]],
  ["2024-04-01", "2024-04-01", true, 1, [1]],
  ["2024-04-01", "2024-04-01", false, 0, []],
  ["0099-12-31", "0100-01-01", true, 2, [1, 1]],
  ["9999-12-31", "9999-12-31", true, 1, [1]],
])("%s to %s, inclusive %s", (a,b,include,days,expected) => {
  const range = calculateRange(a,b,include);
  expect(range.days).toBe(days);
  expect([...splitMonths(range)].map(part => part.days)).toEqual(expected);
});

test.each(["1900-02-29", "2024-04-31", "0000-01-01", "07/06/2024", "", "2024-0-5"])("rejects %s", input => {
  expect(parseDate(input)).toBeNull();
});

test("keeps source row numbers, rejects reversed dates, and retains zero-day ranges for Excel", () => {
  const rows = readBatch("2024/6/19\t2024/7/5\r\n\nwrong\n2025-01-01\t2024-01-02\n2024-02-29\t2024-02-29", false);
  expect(rows[1]).toEqual({row: 3, error: "columns"});
  expect(rows[2]).toEqual({row: 4, error: "reversed"});
  expect([...resultRows(rows)]).toEqual([
    [1,"2024-06-19","2024-07-05",16,"2024-06",12],
    [1,"2024-06-19","2024-07-05",16,"2024-07",4],
    [5,"2024-02-29","2024-02-29",0,"",0],
  ]);
});
