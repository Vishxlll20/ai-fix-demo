// API contract: a profile contains a numeric userId.
function getProfile() {
  return { userId: 42 };
}

module.exports = { getProfile };