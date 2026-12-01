// cPanel / Phusion Passenger entry point.
//
// Passenger's node-loader starts applications with require(startupFile), which
// cannot load the ESM server.js (ERR_REQUIRE_ESM / ERR_REQUIRE_ASYNC_MODULE).
// This CommonJS shim dynamically imports the real entry point instead.
// Passenger has already installed its http.Server.prototype.listen hook by the
// time this file runs, so server.js's listen() is redirected to Passenger's
// socket automatically. Keep using `npm start` / `node server.js` locally.
import("./server.js").catch((error) => {
  console.error("Failed to start Growgar API:", error);
  process.exit(1);
});
