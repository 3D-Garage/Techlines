import { once } from "node:events";
import mongoose from "mongoose";
import { createApp } from "../../app.js";

await mongoose.connect(process.env.QA_MONGO_URI);
const server = createApp().listen(0, "127.0.0.1");
await once(server, "listening");
process.on("disconnect", async () => {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
});
process.send(server.address().port);
