// Runs once, when the data volume is first created.
// The API gets a least-privilege user, never the root account.
db.getSiblingDB("medisync_db").createUser({
  user: "medisync_app",
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: "readWrite", db: "medisync_db" }],
});
