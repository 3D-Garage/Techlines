import axios from "axios";
import { useState } from "react";
import { useSelector } from "react-redux";
import { Button, Input, Text } from "@chakra-ui/react";
import { useLocale } from "../i18n/LocaleProvider";

export default function InvoiceLink({ order }) {
  const { language } = useLocale();
  const hu = language === "hu";
  const token = useSelector(state => state.user.userInfo.token);
  const [number, setNumber] = useState("");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState(false);
  const billing = order.billingAddress;
  async function link() {
    if (!window.confirm((hu ? "Kiállított számla végleges hozzárendelése" : "Permanently link issued invoice") + " – " + number + " / " + order._id)) return;
    try {
      const result = await axios.post("/api/orders/" + order._id + "/invoice", { number }, { headers: { Authorization: "Bearer " + token } });
      setSaved(result.data.invoiceNumber);
      setError(false);
    } catch { setError(true); }
  }
  return <details>
    <summary>{hu ? "Számlázás" : "Billing"} · {order.invoiceNumber || saved || "—"}</summary>
    <Text>{billing.name}</Text>
    <Text>{billing.postalCode} {billing.city}, {billing.address}, {billing.country}</Text>
    {!order.invoiceNumber && !saved && <>
      <Input size="sm" maxLength={80} placeholder={hu ? "Kiállított számla száma" : "Issued invoice number"} value={number} onChange={event => setNumber(event.target.value)} />
      <Button size="xs" isDisabled={!number.trim()} onClick={link}>{hu ? "Hozzárendelés" : "Link invoice"}</Button>
    </>}
    {error && <Text role="alert">{hu ? "Ellenőrizd a számlaszámot és frissítsd a listát." : "Check the number and refresh."}</Text>}
  </details>;
}
