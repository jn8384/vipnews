const tables = {
  appUsers: [],
  bindings: [],
  preferences: [],
  devices: [],
  digests: [],
};

let userSeq = 1000;
let digestSeq = 1;

function nextUserId() {
  userSeq += 1;
  return userSeq;
}

function nextDigestId() {
  digestSeq += 1;
  return digestSeq;
}

module.exports = {
  tables,
  nextUserId,
  nextDigestId,
};
