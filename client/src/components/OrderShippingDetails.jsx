import { useLocale } from "../i18n/LocaleProvider";
import { shippingLabel } from "../i18n/ui";
import { Stack, Text } from "@chakra-ui/react";

export default function OrderShippingDetails({ order, admin = false }) {
  const { messages: { ui } } = useLocale();
  const locker = order.foxpostLocker;
  const address = order.shippingAddress;
  return <Stack spacing="1" whiteSpace="normal" minW="180px">
    <Text fontWeight="semibold">{shippingLabel(order.shippingMethod, ui)}</Text>
    {order.shippingMethod === "foxpost" && locker ? <>
      <Text>{locker.name}</Text><Text>{locker.address}</Text>
      {admin && <><Text>{ui.destinationLockerCode} {locker.operator_id}</Text><Text>{ui.phone2} {order.recipientPhone}</Text></>}
    </> : address && <Text>{address.address}, {address.postalCode} {address.city}, {address.country}</Text>}
  </Stack>;
}
