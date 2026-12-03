const { getProfile } = require("./profile");

test("a profile includes the user's ID", () => {
  expect(getProfile().userId).toBe(42);
});