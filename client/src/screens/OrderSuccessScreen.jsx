import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link as ReactLink, useSearchParams } from "react-router-dom";
import { Alert, AlertIcon, AlertTitle, Button, Stack, Text, Wrap } from "@chakra-ui/react";
import { useLocale } from "../i18n/LocaleProvider";

function PaymentResult({ id, userId, token }) {
  const { messages: { ui }, locale } = useLocale();
  const [order, setOrder] = useState(undefined);

  useEffect(() => {
    const controller = new AbortController();
    async function verify() {
      try {
        const response = await fetch(`/api/orders/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        const paid = data?._id === id && data.user === userId && data.paymentStatus === "COMPLETED"
          && data.paidAt && data.paypalCaptureId && Number.isFinite(data.totalPrice) && data.totalPrice > 0;
        if (!controller.signal.aborted) setOrder(paid ? data : null);
      } catch {
        if (!controller.signal.aborted) setOrder(null);
      }
    }
    verify();
    return () => controller.abort();
  }, [id, userId, token]);

  if (order === undefined) return <Text role="status">{ui.loading}</Text>;
  if (!order) return <Alert status="warning"><AlertIcon />{ui.paymentUnverified}</Alert>;
  return (
    <Alert status="success" flexDirection="column" textAlign="center" rounded="xl" py="12">
      <AlertIcon boxSize="55px" />
      <AlertTitle pt="4" fontSize="2xl">{ui.paymentSuccessful}</AlertTitle>
      <Text mt="2">{ui.yourOrderHasBeenSavedAndIs}</Text>
      <Text>{ui.order} #{order._id}</Text>
      <Text>{ui.total}: {order.totalPrice.toLocaleString(locale)} Ft</Text>
    </Alert>
  );
}

export default function OrderSuccessScreen() {
  const { messages: { ui } } = useLocale();
  const { userInfo } = useSelector((state) => state.user);
  const [params] = useSearchParams();
  const id = params.get("id");
  return (
    <Wrap justify="center" direction="column" align="center" minH="100vh" px="4">
      <Stack maxW="xl" spacing="5">
        {userInfo?.token && userInfo._id && /^[a-f0-9]{24}$/.test(id || "")
          ? <PaymentResult key={id + userInfo._id} id={id} userId={userInfo._id} token={userInfo.token} />
          : <Alert status="warning"><AlertIcon />{ui.paymentUnverified}</Alert>}
        <Button colorScheme="purple" as={ReactLink} to="/your-orders">{ui.viewYourOrders}</Button>
        <Button colorScheme="purple" variant="outline" as={ReactLink} to="/products">{ui.continueShopping2}</Button>
      </Stack>
    </Wrap>
  );
}
