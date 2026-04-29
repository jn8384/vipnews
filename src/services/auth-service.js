const jwt = require("jsonwebtoken");
const { jwt: jwtConfig } = require("../config");

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user.userId),
    },
    jwtConfig.secret,
    { expiresIn: jwtConfig.expiresIn }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, jwtConfig.secret);
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
};
