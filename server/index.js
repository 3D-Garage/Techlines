import { checkRelease } from "./config/release.js";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import connectToDatabase from "./database.js";
import { getCustomOrderConfig } from "./config/customOrders.js";
import { startCheckoutWorker } from "./services/checkoutService.js";
import { createApp } from "./app.js";
import { startConfirmationWorker } from "./services/orderConfirmation.js";
import { startCustomOrderCleanupWorker } from "./services/customOrderStorage.js";

dotenv.config();
checkRelease();
const storefrontDirectory = process.env.SERVE_STOREFRONT === "true"
  ? fileURLToPath(new URL("../client/build", import.meta.url))
  : undefined;
const app = createApp({ storefrontDirectory });
getCustomOrderConfig();
await connectToDatabase();
startCustomOrderCleanupWorker();
startConfirmationWorker();
try {
  await startCheckoutWorker();
} catch {
  console.error("Checkout disabled. Check PayPal configuration, database prerequisites and worker startup.");
}

const port = process.env.PORT || 5000;

app.listen(port, () => {
  console.log(`Server runs on port ${port}.`);
});
