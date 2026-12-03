const fs = require("node:fs");

const failure = fs.readFileSync("failure.log", "utf8");
const changes = fs.readFileSync("change.diff", "utf8");
const code = fs.readFileSync("profile.js", "utf8");

console.log("=== Jest failure ===");
console.log(failure);

console.log("=== What changed ===");
console.log(changes);

console.log("=== Current code ===");
console.log(code);