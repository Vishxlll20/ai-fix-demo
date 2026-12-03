const { getScore } = require("./score");

test("getScore returns the number 42", () => {
  expect(getScore()).toBe(42);
});