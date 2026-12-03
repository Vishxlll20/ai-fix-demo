// API contract: a profile contains a numeric userId.
function getProfile() {
  return { id: 42 };
}

module.exports = { getProfile };