import { useLocale } from "../i18n/LocaleProvider";
import { PayPalScriptProvider, PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertIcon, Box, Spinner, useColorModeValue as mode } from "@chakra-ui/react";
// This values are the props in the UI
const style = { layout: "vertical", color: "gold" };

const ButtonWrapper = ({
  showSpinner,
  total,
  onPaymentError,
  cart,
  shippingMethod,
  disabled,
  shippingAddress,
  foxpostLockerId,
  recipientPhone,
  checkout,
  recovery,
}) => {
  const [{ isPending }] = usePayPalScriptReducer();
  // The SDK keeps callbacks from its initial render. Read the latest form values.
  const values = useRef();
  const numericTotal = Number(typeof total === "function" ? total() : total || 0);
  values.current = { cart, shippingMethod, shippingAddress, foxpostLockerId, recipientPhone, checkout, recovery, disabled, onPaymentError, expectedTotal: Math.round(numericTotal) };

  return (
    <>
      {showSpinner && isPending && <div className="spinner" />}
      <PayPalButtons
        disabled={disabled}
        style={style}
        forceReRender={[Math.round(numericTotal), "HUF"]}
        fundingSource={undefined}
        createOrder={async () => {
          try {
            const current = values.current;
            if (current.disabled) throw new Error("A fizetés indításához ellenőrizd és fogadd el a rendelés adatait.");
            return await current.checkout.create({
                items: current.cart.map((i) => ({ productId: i.id, qty: i.qty })),
                shippingMethod: current.shippingMethod,
                expectedTotal: current.expectedTotal,
                billingAddress: current.recovery?.billingAddress,
                ...(current.shippingMethod === "foxpost" ? { foxpostLockerId: current.foxpostLockerId, recipientPhone: current.recipientPhone } : { shippingAddress: current.shippingAddress }),
            }, current.recovery);
          } catch (e) {
            values.current.onPaymentError(e);
            throw e;
          }
        }}
        onApprove={async function (data) {
          try {
            await values.current.checkout.approve(data.orderID);
          } catch (e) {
            values.current.onPaymentError(e);
          }
        }}
        onCancel={async (data) => { await values.current.checkout.cancel(data.orderID); }}
        onError={(err) => {
          values.current.onPaymentError(err);
        }}
      />
    </>
  );
};

const PayPalButton = ({ total, onPaymentError, cart, shippingMethod, shippingAddress, foxpostLockerId, recipientPhone, disabled, checkout, recovery }) => {
  const { messages: { ui } } = useLocale();
  const [clientId, setClientId] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const borderColor = mode("gray.200", "gray.700");
  const background = mode("white", "transparent");

  useEffect(() => {
    let disposed = false;
    let timer;
    let controller;
    const loadClientId = async () => {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch("/api/paypal/client-id", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const { clientId: id } = await response.json();
        if (typeof id !== "string" || !id.trim()) throw new Error();
        if (!disposed) {
          setClientId(id);
          setUnavailable(false);
        }
      } catch {
        if (!disposed) setUnavailable(true);
      } finally {
        clearTimeout(timeout);
        if (!disposed) timer = setTimeout(loadClientId, 30000);
      }
    };
    loadClientId();
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  if (unavailable) return <Alert status="error" rounded="md"><AlertIcon />{ui.paypalIsUnavailable}</Alert>;
  if (!clientId) return <Spinner color="purple.500" alignSelf="center" />;
  const cspNonce = document.querySelector('meta[name="csp-nonce"]')?.nonce;

  return (
    <Box
      border="1px solid"
      borderColor={borderColor}
      borderRadius="md"
      overflow="hidden"
      p={2}
      bg={background}
    >
      <PayPalScriptProvider
        options={{
          "client-id": clientId,
          currency: "HUF",
          components: "buttons",
          ...(cspNonce ? { "data-csp-nonce": cspNonce } : {}),
        }}
      >
        <ButtonWrapper
          showSpinner={false}
          total={total}
          onPaymentError={onPaymentError}
          cart={cart}
          shippingMethod={shippingMethod}
          shippingAddress={shippingAddress}
          foxpostLockerId={foxpostLockerId}
          recipientPhone={recipientPhone}
          checkout={checkout}
          recovery={recovery}
          disabled={disabled}
        />
      </PayPalScriptProvider>
    </Box>
  );
};

export default PayPalButton;
