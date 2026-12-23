import { Checkbox, FormControl, FormLabel, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { useLocale } from "../i18n/LocaleProvider";

export default function BillingAddress({ billing, setBilling, same, setSame, separate, method, lockedCheckout }) {
  const { language, messages: { ui } } = useLocale();
  const hu = language === "hu";
  const saved = lockedCheckout?.billingAddress || lockedCheckout?.payload?.billingAddress;
  if (lockedCheckout && !saved) return null;
  const fields = saved || billing;
  return <Stack borderWidth="1px" rounded="lg" spacing="3" p="5">
    <Heading size="md">{hu ? "Számlázási adatok" : "Billing details"}</Heading>
    {!lockedCheckout && method !== "foxpost" && <Checkbox colorScheme="purple" isChecked={same} onChange={event => setSame(event.target.checked)}>
      {hu ? "A számlázási cím megegyezik a szállítási címmel" : "Use the delivery address for billing"}
    </Checkbox>}
    {saved || separate ? [["name", hu ? "Számlázási név" : "Billing name", 150], ["address", ui.streetAddress, 300],
      ["postalCode", ui.postalCode, 60], ["city", ui.city, 120], ["country", ui.country, 2]].map(([key, label, max]) =>
      <FormControl key={key} isRequired isDisabled={Boolean(saved)}>
        <FormLabel>{label}</FormLabel>
        <Input name={"billing-" + key} maxLength={max} value={fields[key]} onChange={event => setBilling({ ...billing, [key]: event.target.value })} />
      </FormControl>) : <Text>{billing.name}</Text>}
  </Stack>;
}
