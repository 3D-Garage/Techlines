import { useLocale } from "../i18n/LocaleProvider";
import { Alert, Button, Flex, Heading, Stack, Text, useColorModeValue, Badge } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { FaArrowRight } from "react-icons/fa";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

function validQuote(data) {
  return data?.currency === "HUF" && data.shippingMethod === "standard"
    && [data.subtotal, data.shippingPrice, data.total].every(value => Number.isSafeInteger(value) && value >= 0)
    && data.total > 0 && data.total === data.subtotal + data.shippingPrice;
}

const CartOrderSummary = () => {
  const { messages: { ui } } = useLocale();
  const cart = useSelector(state => state.cart.cart);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const navigate = useNavigate();
  const muted = useColorModeValue("gray.600", "gray.400");
  // Invalidate the previous price during render, before the next effect runs.
  const current = result?.cart === cart && result.retry === retry ? result : null;
  const quote = current?.quote;

  useEffect(() => {
    const controller = new AbortController();
    async function fetchQuote() {
      try {
        const response = await fetch("/api/checkout/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            items: cart.map(item => ({ productId: item.id, qty: item.qty })),
            shippingMethod: "standard",
          }),
        });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setResult({ cart, retry, quote: validQuote(data) ? data : null });
      } catch {
        if (!controller.signal.aborted) setResult({ cart, retry, quote: null });
      }
    }
    fetchQuote();
    return () => controller.abort();
  }, [cart, retry]);

  return (
    <Stack spacing={8} borderWidth="1px" rounded="lg" padding={8} w="full">
      <Heading size="md">{ui.orderSummary}</Heading>
      {!current ? <Text role="status">{ui.loading}</Text> : !quote ? (
        <Stack>
          <Alert status="error">{ui.unableToCalculateTheLatestOrderTotals}</Alert>
          <Button onClick={() => setRetry(value => value + 1)}>{ui.reloadQuote}</Button>
        </Stack>
      ) : (
        <Stack spacing={"6"}>
          <Flex justify={"space-between"}>
            <Text fontWeight={"medium"} color={muted}>
              {ui.subtotal}
            </Text>
            <Text fontWeight={"medium"}>{quote.subtotal.toLocaleString("hu-HU")} Ft</Text>
          </Flex>
          <Flex justify={"space-between"}>
            <Text fontWeight={"medium"} color={mode("gray.600", "gray.400")}>
              {ui.shipping}
            </Text>
            <Text fontWeight={"medium"}>
              {quote.shippingPrice === 0 ? (
                <Badge rounded="full" px="2" fontSize="0.8em" colorScheme="green">
                  {ui.free}
                </Badge>
              ) : (
                `${quote.shippingPrice.toLocaleString("hu-HU")} Ft`
              )}
            </Text>
          </Flex>
          <Flex justify="space-between">
            <Text fontSize="l" fontWeight="extrabold">
              {ui.total}
            </Text>
            <Text fontSize="l" fontWeight="extrabold">
              {quote.total.toLocaleString("hu-HU")} Ft
            </Text>
          </Flex>
        </Stack>
      )}
      <Button
        colorScheme="purple"
        size="lg"
        rightIcon={<FaArrowRight />}
        isDisabled={!quote}
        onClick={() => navigate("/checkout")}
      >
        {ui.checkout}
      </Button>
    </Stack>
  );
};
export default CartOrderSummary;
